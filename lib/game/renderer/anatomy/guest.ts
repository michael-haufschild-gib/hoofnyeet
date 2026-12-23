import { Container, Texture } from 'pixi.js';
import { strip } from '../../art/ribbon';
import { smoothStep } from '../../weather/clock';
import type { BoundSkin } from '../../art/spine/skin';
import type { SkeletonPose } from '../../art/spine/skeleton';
import type { CoatView, StageBody } from './placement';

const slices = 11;

// A wet leash whose ends stay on the moving abdomen and passenger.
// At full extension the folds pull straight. The tension eases on
// descent. No full-screen blend, draw calls or new points per strip.
function bend(
  mesh: ReturnType<typeof strip>,
  x: number,
  y: number,
  unit: number,
  t: number,
) {
  const len = Math.hypot(x, y);
  mesh.visible = len > unit * 14;
  if (!mesh.visible) return;
  const ux = x / len,
    uy = y / len;
  const g = mesh.geometry;
  const slack = 1 - smoothStep(50, 127, len / unit);
  const width = unit * (6 + 4 * slack);
  for (let i = 0; i <= slices; i++) {
    const w = i / slices;
    const arch = w * (1 - w) * 4;
    const bow = unit * arch * (3 + slack * 24) * Math.cos(w * 6 + 11 * t);
    const a = x * w - uy * bow;
    const b = y * w + ux * bow + unit * arch * slack * 14;
    g.positions[i * 4] = a - uy * width;
    g.positions[i * 4 + 1] = b + ux * width;
    g.positions[i * 4 + 2] = a + uy * width;
    g.positions[i * 4 + 3] = b - ux * width;
  }
  g.getBuffer('aPosition').update();
}

function confine(value: number, lo: number, hi: number, edge: number) {
  if (hi - lo <= 2 * edge) return (hi + lo) / 2;
  return Math.max(lo + edge, Math.min(hi - edge, value));
}

/** A separately rotating comedian. Keep the expression the right way
 * up while its owner tumbles. The leash is in the parent's world space. */
export class Guest extends Container {
  private readonly strand = this.addChild(
    strip('entrails', Texture.EMPTY, slices),
  );
  private readonly actor: BoundSkin;

  constructor(actor: BoundSkin) {
    super({ label: 'organ-escape' });
    this.actor = this.addChild(actor);
    const uv = this.strand.geometry.uvs;
    for (let i = 0; i <= slices; i++) {
      uv[4 * i] = 0;
      uv[4 * i + 2] = 1;
      uv[4 * i + 1] = uv[4 * i + 3] = i / slices;
    }
    this.strand.geometry.getBuffer('aUV').update();
  }

  fit(
    r: CoatView,
    body: StageBody,
    pose: SkeletonPose,
    face: Container,
    guest: Texture,
    cord: Texture,
    age: number,
  ) {
    const { scale: s, x, y, angle } = body;
    const a = pose.bone('guest');
    const b = pose.bone('belly');
    const c = Math.cos(angle),
      v = Math.sin(angle);
    const originX = x + s * (b.x * c - b.y * v) * 0.63;
    const originY = y + s * (b.x * v + b.y * c) * 0.63;
    const gap = (face.x - x) / s;
    // The cook and the balloon dog pop out on the free side of the
    // neck. Smooth the crossover through the top of the arc.
    const side = gap / Math.hypot(51, gap);
    const lift = smoothStep(0, 0.18, age) * (1 - smoothStep(0.525, 0.79, age));
    const left = -r.world.x / r.zoom;
    const right = left + r.w / r.zoom;
    const top = ((r.framing?.safeTop ?? r.hudInset) - r.world.y) / r.zoom;
    // Keep the reaction readable at arm's length. Confine the rotating
    // cheeks as well as the middle of the face, including in landscape.
    const unit = s * Math.min(1.24, Math.max(1, 68 / (71 * s * r.zoom)));
    const dx = a.x * side * (1 + lift * 0.12);
    const dy = a.y - lift * (42 - 20 * Math.abs(side));
    const edge = 52 * unit * Math.max(a.sx, a.sy);
    const px = confine(x + s * dx, left, right, edge);
    const py = confine(y + s * dy, top, -4, edge);
    this.actor.texture = guest;
    this.actor.position.set(px - a.x * unit, py - a.y * unit);
    this.actor.scale.set(71 * unit);
    this.actor.deform();
    this.actor.boundsArea.copyFrom(this.actor.geometry.bounds.rectangle);
    this.strand.position.set(originX, originY);
    this.strand.texture = cord;
    bend(this.strand, px - originX, py - originY, s, age);
  }

  override destroy() {
    if (this.destroyed) return;
    this.strand.geometry.destroy();
    super.destroy({ children: true });
  }
}
