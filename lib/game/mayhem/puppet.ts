import { Container, Mesh, MeshGeometry, type Texture } from 'pixi.js';
import type { Speech } from './lines';
import { isJaw, joints, syllable, type Bend, type Joint } from './rig';

/** Cells across and down. Small eyes in a wide drawing need narrow ones. */
interface Weave {
  across: number;
  down: number;
}
const SQUARE: Weave = { across: 36, down: 36 };
/** For anything about four times as wide as it is tall. */
export const BANNER: Weave = { across: 84, down: 16 };

/** Every crossing of the weave as shares of the drawing. */
function crossings({ across, down }: Weave) {
  const at = new Float32Array((across + 1) * (down + 1) * 2);
  for (let i = 0; i < at.length / 2; i++) {
    at[i * 2] = (i % (across + 1)) / across;
    at[i * 2 + 1] = Math.floor(i / (across + 1)) / down;
  }
  return at;
}

/** Drawings held per scene second. Smooth joints look like paper dolls. */
const HOLDS = 11;
/** Share of a joint that moves as one stiff piece. */
const CORE = 0.5;

/** A fist, a horse or a wall pushing into the drawing. Offsets are shares of
 * the longest side, measured from the centre. */
export interface Punch {
  x: number;
  y: number;
  depth: number;
}

/** Where and how one drawing is shown. */
export interface Pose {
  x: number;
  y: number;
  size: number;
  lean: number;
  squash: number;
  /** Width as a share. Negative faces the other way. */
  turn?: number;
  alpha?: number;
  /** Scene seconds driving its joints. */
  t: number;
  /** How far the joints go. One is agitated, a half is relaxed. */
  mood: number;
  punch?: Punch;
  speech?: Speech;
}

interface Hinge {
  joint: Joint;
  /** Origin of the movement in drawing units. */
  x: number;
  y: number;
  vertices: Uint16Array;
  weights: Float32Array;
}

interface Skeleton {
  rest: Float32Array;
  hinges: readonly Hinge[];
}

function grip(distance: number) {
  const p = Math.max(0, Math.min(1, (1 - distance) / (1 - CORE)));
  return p * p * (3 - 2 * p);
}

function hinge(joint: Joint, rest: Float32Array, w: number, h: number): Hinge {
  const cx = (joint.x - 0.5) * w;
  const cy = (joint.y - 0.5) * h;
  const found: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i < rest.length; i += 2) {
    const dx = (rest[i] ?? 0) - cx;
    const dy = (rest[i + 1] ?? 0) - cy;
    const weight = grip(Math.hypot(dx, dy) / joint.reach);
    if (weight <= 0) continue;
    found.push(i);
    weights.push(weight);
  }
  return {
    joint,
    x: (joint.px - 0.5) * w,
    y: (joint.py - 0.5) * h,
    vertices: new Uint16Array(found),
    weights: new Float32Array(weights),
  };
}

function skeleton(drawing: string, texture: Texture, weave: Weave): Skeleton {
  const longest = Math.max(texture.width, texture.height);
  const w = texture.width / longest;
  const h = texture.height / longest;
  const rest = crossings(weave).map(
    (share, i) => (share - 0.5) * (i % 2 ? h : w),
  );
  return {
    rest,
    hinges: joints(drawing).map((joint) => hinge(joint, rest, w, h)),
  };
}

function lattice(weave: Weave) {
  const uvs = crossings(weave);
  const side = weave.across + 1;
  const indices: number[] = [];
  for (let i = 0; i < weave.across * weave.down; i++) {
    const a = Math.floor(i / weave.across) * side + (i % weave.across);
    indices.push(a, a + 1, a + side, a + 1, a + side + 1, a + side);
  }
  const geometry = new MeshGeometry({
    positions: new Float32Array(uvs.length),
    uvs,
    // Assigning the short indices afterwards also updates the byte size.
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array(indices);
  return geometry;
}

function bend(at: Float32Array, hinge: Hinge, by: Bend) {
  const { x: ox, y: oy, vertices, weights } = hinge;
  for (let k = 0; k < vertices.length; k++) {
    const i = vertices[k] ?? 0;
    const weight = weights[k] ?? 0;
    const dx = (at[i] ?? 0) - ox;
    const dy = (at[i + 1] ?? 0) - oy;
    at[i] = ox + dx + weight * (dx * (by.a - 1) + dy * by.b + by.x);
    at[i + 1] = oy + dy + weight * (dx * by.c + dy * (by.d - 1) + by.y);
  }
}

/** The outline never sits still in a hand-drawn film. */
function boil(at: Float32Array, hold: number) {
  for (let i = 0; i < at.length; i += 2) {
    const x = at[i] ?? 0;
    const y = at[i + 1] ?? 0;
    at[i] = x + 0.0022 * Math.sin(y * 31 + hold * 2.4);
    at[i + 1] = y + 0.0022 * Math.sin(x * 27 + hold * 1.7);
  }
}

/** Give way around the fist, then close in behind it. */
function press(at: Float32Array, { x, y, depth }: Punch) {
  for (let i = 0; i < at.length; i += 2) {
    const dx = (at[i] ?? 0) - x;
    const dy = (at[i + 1] ?? 0) - y;
    const near = Math.exp(-(dx * dx + dy * dy) * 9);
    at[i] = x + dx + depth * near * (1 - 0.35 * Math.max(0, dx));
    at[i + 1] = y + dy * (1 + depth * near * 1.1);
  }
}

/** Mouths that follow the words. All others keep screaming. */
function speakers(hinges: readonly Hinge[], speech?: Speech) {
  if (!speech) return [];
  const jaws = hinges.filter(({ joint }) => isJaw(joint));
  if (speech.choir) return jaws;
  const [x, y] = speech.head;
  const far = ({ joint }: Hinge) => Math.hypot(joint.x - x, joint.y - y);
  return jaws.sort((a, b) => far(a) - far(b)).slice(0, 1);
}

class Doll {
  readonly view: Mesh<MeshGeometry>;

  constructor(texture: Texture, weave: Weave) {
    this.view = new Mesh({ geometry: lattice(weave), texture });
  }

  draw({ rest, hinges }: Skeleton, texture: Texture, pose: Pose) {
    const { view } = this;
    const at = view.geometry.positions;
    const hold = Math.floor(pose.t * HOLDS);
    const t = hold / HOLDS;
    at.set(rest);
    const mouths = speakers(hinges, pose.speech);
    const word = syllable(pose.speech?.open ?? 0);
    for (const hinge of hinges) {
      const { move, by, pace, lag } = hinge.joint;
      const talks = mouths.includes(hinge);
      bend(at, hinge, talks ? word : move(t, by * pose.mood, pace, lag));
    }
    boil(at, hold);
    if (pose.punch) press(at, pose.punch);
    view.geometry.getBuffer('aPosition').update();
    view.texture = texture;
    view.position.set(pose.x, pose.y);
    view.rotation = pose.lean;
    const wide = (pose.size * (pose.turn ?? 1)) / pose.squash;
    view.scale.set(wide, pose.size * pose.squash);
    view.alpha = pose.alpha ?? 1;
    view.visible = true;
  }

  dispose() {
    this.view.geometry.destroy(true);
    this.view.destroy();
  }
}

/** Finished drawings that act. Each one moves at its own joints instead of
 * sliding through the picture as a sticker. */
export class Troupe {
  readonly view: Container;
  private readonly art: Record<string, Texture>;
  private readonly dolls: Doll[] = [];
  private readonly skeletons = new Map<string, Skeleton>();
  private readonly weave: Weave;
  private used = 0;

  constructor(art: Record<string, Texture>, label: string, weave = SQUARE) {
    this.art = art;
    this.weave = weave;
    this.view = new Container({ label });
  }

  begin() {
    this.used = 0;
  }

  /** A recoloured print can stand in for the drawing. */
  print(drawing: string, pose: Pose, texture = this.art[drawing]) {
    if (!texture) return;
    let bones = this.skeletons.get(drawing);
    if (!bones) {
      bones = skeleton(drawing, texture, this.weave);
      this.skeletons.set(drawing, bones);
    }
    const doll = (this.dolls[this.used] ??= new Doll(texture, this.weave));
    this.used++;
    if (!doll.view.parent) this.view.addChild(doll.view);
    doll.draw(bones, texture, pose);
  }

  end() {
    for (const { view } of this.dolls.slice(this.used)) view.visible = false;
  }

  dispose() {
    for (const doll of this.dolls) doll.dispose();
    this.view.destroy();
  }
}
