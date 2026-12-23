import { Texture } from 'pixi.js';
import { BoundSkin } from '../../../art/spine/skin';
import { SkeletonPose } from '../../../art/spine/skeleton';
import { TRACK, type GameState } from '../../../game-state';
import { gout } from '../../../acts/crossing';
import { noise } from '../../../catalogue/escalation';
import { ruptureKind } from '../../../crash/injury/butchery';
import { smoothStep } from '../../../weather/clock';
import type { ArcadeShot } from '../../../crew/sightlines';
import { shrink, solid } from '../../motion/exit';
import type { Players } from '../../gear/players';
import { BITERS, CELL } from '../ink';
import { biteRig } from './rig';

const rig = biteRig();
interface Screen {
  w: number;
  h: number;
}
interface Hip {
  angle: number;
  x: number;
  y: number;
  size: number;
}

// Launched by the spring, hang back while opening the jaws, then catch
// the rotating hip. Spit the mouthful straight out towards the viewer.
function swoop(r: Screen, s: GameState, base: Hip, t: number) {
  const unit = Math.min(r.w, r.h, 690);
  const size = Math.min(unit * 0.32, Math.max(unit * 0.206, base.size * 0.91));
  const start = smoothStep(-0.21, 0.41, t);
  const snap = smoothStep(gout.rise - 0.19, gout.rise - 0.013, t);
  const leave = smoothStep(0.12, 0.78, t - gout.rise);
  const back = smoothStep(0.32, 0.7, t);
  const up = 0.42 + noise(s.seed, 853) * 0.45;
  const c = Math.cos(base.angle),
    q = Math.sin(base.angle);
  const load = 1.09 + 0.24 * back;
  const startX = 0.72 + 0.54 * (1 - start);
  const startY = -0.57 + Math.sin(start * Math.PI) * 0.83;
  const dx = startX + (load - startX) * start;
  const dy = startY + (up + 0.33 * back - startY) * start;
  const tuck = 1 - snap + leave;
  const swing = 1 - 0.16 * (1 - c);
  const reach = 0.4 + (dx - 0.4) * tuck * swing;
  const lift = 0.04 + (dy - 0.04) * tuck * swing + 0.52 * leave;
  const sling = smoothStep(0.63, 1.05, t - gout.rise);
  const arc = lift + 0.32 * Math.sin(leave * Math.PI);
  const x = base.x + size * (arc * q - reach * c);
  const y = base.y - size * (arc * c + reach * q);
  const turn = noise(s.seed, 831) < 0.5 ? -1 : 1;
  return {
    x:
      Math.max(0.54 * size, Math.min(r.w - 0.54 * size, x)) -
      size * sling * 1.87 * c,
    y:
      Math.max(0.64 * size, Math.min(r.h - 0.64 * size, y)) +
      size * sling * (0.91 - 1.87 * q),
    angle:
      base.angle -
      0.2 * (1 - start) +
      0.31 * back * (1 - snap) +
      turn * (leave * 0.32 + sling * 2.44),
    size: size * (0.37 + 0.63 * smoothStep(-0.26, 0.06, t) + 0.35 * leave),
    alpha: smoothStep(-0.28, -0.09, t) * (1 - sling),
  };
}

// On a keyboard the centre of the top edge is reserved for the key.
// Dip under the lettering on the chase, without losing contact on a roll.
function duck(
  b: ReturnType<typeof swoop>,
  hip: Hip,
  word: NonNullable<ArcadeShot['wager']>,
) {
  const x = Math.max(word.left - b.x, b.x - word.right, 0);
  const avoid = 1 - smoothStep(b.size * 0.32, b.size * 0.91, x);
  const deficit = word.bottom + 10 + 0.56 * b.size - b.y;
  if (deficit <= 0 || !avoid) return;
  const shift = Math.min(
    deficit,
    b.size * 0.16,
    Math.max(0, hip.y - b.y - b.size * 0.28),
  );
  b.y += shift * avoid;
  b.size -= Math.min((deficit - shift) * 1.65, b.size * 0.32) * avoid;
}

function biteTime(s: GameState) {
  if (s.phase === 'compression') return s.phaseTime - TRACK.compressionTime;
  return s.phase === 'flight' ? s.phaseTime : -1;
}

function flap(
  p: Players,
  b: ReturnType<typeof swoop>,
  t: number,
  side: number,
) {
  const oscillate = Math.sin(33 * t);
  const hinge = b.angle + oscillate * 1.07;
  const dx = -side * b.size * 0.37;
  const dy = b.size * (0.12 * oscillate - 0.19);
  const c = Math.cos(b.angle),
    q = Math.sin(b.angle);
  p.print(
    'quackWing',
    b.x + dx * c - dy * q,
    b.y + dx * q + dy * c,
    b.size * 0.61,
    hinge,
    b.alpha,
    -side,
  );
}

// On a slow link the two actual plates of the trampoline can fly.
// Hinge their enamel at the back of the smile. The Spine crown and jaw
// tracks close the incisors on the same frame as every other guest.
function plate(
  p: Players,
  b: ReturnType<typeof swoop>,
  pose: SkeletonPose,
  side: number,
  top: boolean,
) {
  const bone = pose.bone(top ? 'crown' : 'jaw');
  const cheek = pose.bone('cheeks');
  const tilt = b.angle + side * cheek.rotation;
  const gape = top ? Math.min(0, bone.angle) : Math.max(0, bone.angle);
  const width = b.size * cheek.scaleX;
  const dx = side * width * (bone.dx / CELL - 0.4 + 0.42 * Math.cos(gape));
  const dy = width * ((top ? -0.106 : 0.075) + 0.42 * Math.sin(gape));
  const c = Math.cos(tilt);
  const q = Math.sin(tilt);
  p.print(
    top ? 'upperPlate' : 'lowerPlate',
    b.x + c * dx - q * dy,
    b.y + q * dx + c * dy,
    width,
    tilt + side * gape,
    b.alpha,
    side,
  );
}

/** One skinned actor, no new sprite pools. Rewind and replay select the
 * very same time in the slot and joint tracks. */
export class Ambush {
  private readonly pose = new SkeletonPose(rig);
  private borrowed?: number;
  readonly view: BoundSkin;
  constructor() {
    const binding = rig.skins[0]?.attachments.snout[BITERS[0] + '-0'];
    if (!binding) throw Error('Missing jaw mesh');
    this.view = new BoundSkin('sweet-tooth', Texture.EMPTY, this.pose, binding);
    this.view.visible = false;
  }
  draw(
    p: Players,
    r: Screen,
    s: GameState,
    hip: Hip,
    word?: ArcadeShot['wager'],
  ) {
    this.view.visible = false;
    if (s.phase === 'runup' || s.phase === 'approach')
      this.borrowed = undefined;
    const t = biteTime(s);
    if (t < -0.28 || t > gout.rise + 1.05) return;
    const b = swoop(r, s, hip, t);
    if (word && r.w >= 660 && r.w > r.h) duck(b, hip, word);
    this.poseAt(p, s, t, b);
  }
  /** Her second note throws the passenger straight into this mouth. */
  poseAt(
    p: Players,
    s: GameState,
    t: number,
    b: ReturnType<typeof swoop>,
    side = 1,
  ) {
    const clip = BITERS[ruptureKind(s.bill?.wipeout)] ?? BITERS[0];
    const slot = rig.animations[clip]?.slots.snout.attachment;
    let name = clip + '-0';
    for (const frame of slot ?? []) {
      if (t < frame.time) break;
      name = frame.name;
    }
    const wet = p.art[name];
    // Keep the same guest for the whole chase and its operatic return.
    // Never put a new face on a half-finished bite.
    if (!wet || this.borrowed === s.seed) {
      this.borrowed = s.seed;
      this.view.visible = false;
      this.pose.apply('rattle', Math.max(0, t));
      flap(p, b, t, side);
      plate(p, b, this.pose, side, true);
      plate(p, b, this.pose, side, false);
      return;
    }
    if (clip !== 'borer' && clip !== 'slurp') flap(p, b, t, side);
    const mesh = this.view;
    mesh.visible = true;
    mesh.position.set(b.x, b.y);
    mesh.rotation = b.angle;
    const size = b.size * shrink(b.alpha);
    mesh.scale.set(size * side, size);
    mesh.alpha = solid(b.alpha);
    mesh.texture = wet;
    this.pose.apply(clip, Math.max(0, t));
    mesh.deform();
  }
}
