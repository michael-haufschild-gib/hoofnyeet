import { artFoot, GROUND_Y } from '../../art/geometry';
import {
  impactWeight,
  noise,
  type CarnageCue,
  type ContactLoad,
} from '../../catalogue/escalation';
import { CHEAP_SHOT_SPAN } from '../../catalogue/encores/antics';
import {
  controlledBody,
  type BodyPose,
  type CrashFrame,
} from '../../catalogue/wreck';
import { SCALE } from '../../crash/stage';
import type { Players } from '../gear/players';
import { clamp, ease } from '../motion/easing';

/**
 * One projected clot in world pixels. Age zero is its own touchdown.
 * Before then the negative clock gives the last part of the falling arc.
 * The sign of run determines which end of the brush trails into scratches.
 */
export class RoadMark {
  x = 0;
  age = 0;
  vx = 0;
  fall = 0;
  seed = 0;
  gravity = 0;
  weight = 0;
  run = 0;
  projected = false;
  entry = false;
  boot = false;

  load(
    c: CarnageCue,
    hit: ContactLoad,
    age: number,
    gravity: number,
    still: boolean,
  ) {
    // Spill throws the spray back along the normal. The heavier clot keeps
    // part of the incoming momentum and runs off the far side of a prop.
    const depth = GROUND_Y - c.y;
    const slide = hit.ny * hit.slide * SCALE;
    // A glancing hit runs through. A hard head-on hit sends a jet back
    // toward the rider while the tangential part keeps its momentum.
    const carry = 1 - 1.55 * ease((hit.speed - 16) / 12);
    const run = hit.nx * hit.speed * SCALE * 0.42 * carry + slide * 0.7;
    const down =
      SCALE * (hit.ny * hit.speed * 0.23 - hit.nx * hit.slide * 0.32);
    this.projected = depth > 1;
    this.fall = Math.sqrt(down * down + 2 * gravity * Math.max(0, depth));
    const flight = this.projected ? (this.fall - down) / gravity : 0;
    this.vx = this.projected ? Math.max(-910, Math.min(910, run)) : slide;
    this.x = c.x + flight * this.vx;
    this.age = age - flight;
    this.gravity = gravity;
    this.weight = impactWeight(hit);
    this.seed = c.seed;
    this.entry = !!hit.rig;
    this.boot = !!hit.boot;
    // The leading edge starts at the impact speed. Stop it with constant
    // drag, leaving the back end nailed to the original contact.
    const t = still ? 1 : clamp(this.age / 0.52);
    this.run = Math.max(-474, Math.min(474, this.vx * 0.26)) * t * (2 - t);
  }

  get side() {
    return this.vx < 0 ? -1 : 1;
  }
}

/** Last quarter-second of flight, in the direction of the velocity vector. */
export function rain(p: Players, m: RoadMark) {
  const { x, age, vx, fall, gravity } = m;
  const y = age * (fall + age * gravity * 0.5);
  const angle = Math.atan2(fall + gravity * age, vx) - Math.PI * 0.5;
  p.print(
    'droplet',
    x + vx * age,
    y,
    14 + 8 * m.weight,
    angle,
    ease(1 + age / 0.24),
    1,
    1.28,
  );
}

// The leading jet hitting the road gets a low, brief splash of its own.
// Direct floor impacts already have the much larger crown in Spill.
function slap(p: Players, m: RoadMark) {
  const { age, x, weight, side } = m;
  const fan = ease((age + 0.02) / 0.096) * (1 - ease((age - 0.07) / 0.19));
  const height = (25 + 11 * weight + Math.min(26, m.fall * 0.033)) * fan;
  if (height < 2) return;
  const width = (46 + 31 * weight) * (0.71 + age * 2.3);
  const squash = Math.sqrt(height / width);
  p.print(
    'bloodCrown',
    x + m.run * 0.2,
    5 - height * 0.32,
    width * squash,
    0,
    fan,
    side,
    squash,
  );
}

// The three drips in the clot painting are asymmetric. Pick a lobe to
// stretch, let it neck down and detach, then let the bead fall freely.
function pour(
  p: Players,
  m: RoadMark,
  width: number,
  other: boolean,
  alpha: number,
) {
  const n = noise(m.seed, other ? 3 : 1);
  const t = m.age - (other ? 0.16 : 0.048) - 0.061 * n;
  const snap = 0.19 + n * 0.21;
  if (t <= 0 || t > snap + 0.48) return;
  const x =
    m.x + width * m.side * (other ? -0.192 : 0.055 + 0.145 * noise(m.seed, 4));
  const length = (19 + 30 * n + 6 * m.weight) * ease(t / snap);
  const free = Math.max(0, t - snap);
  const y = 21 + length + 0.5 * m.gravity * free ** 2;
  // A tapered cord shrinks back into the stain once the bulb comes off.
  const pull = 1 - ease(free / 0.093);
  const stretch = 1.5 + n * 0.79;
  if (pull > 0)
    p.print(
      'droplet',
      x,
      20 + length * pull * 0.46,
      ((length + 11) * pull) / stretch,
      0,
      alpha,
      1,
      stretch,
    );
  const mass = (13 + n * 10 + m.weight * 2) * ease(t * 9);
  p.print(
    'droplet',
    x,
    y,
    mass,
    0,
    alpha * (1 - ease((free - 0.28) / 0.2)),
    1,
    1 + free,
  );
}

function pool(
  p: Players,
  m: RoadMark,
  size: number,
  wet: number,
  lively: boolean,
) {
  const { x, weight, side, age } = m;
  const width = size * (0.74 + noise(m.seed, 2) * 0.25);
  const height = Math.min(width * 0.59, 29 + 12 * weight);
  const squeeze = Math.sqrt(height / width);
  if (lively && age < 1.1) {
    pour(p, m, width, false, wet);
    if (weight === 3 && p.density > 0.5) pour(p, m, width, true, wet);
  }
  p.print(
    'clot',
    x,
    16,
    width * squeeze,
    side * (noise(m.seed, 7) - 0.5) * 0.21,
    wet,
    side,
    squeeze,
  );
}

/** A still stain on reduced motion. Otherwise stretch along the signed
 * road velocity, with a wider spill at the point of a harder blow. */
export function skid(p: Players, m: RoadMark, still: boolean, wet: number) {
  const { age, run, x, weight, side } = m;
  const heavy = weight > 1;
  const spread = still ? 1 : 0.31 + 0.69 * ease(age * 10);
  const size = (68 + 33 * weight) * spread;
  const lively = !still && !m.boot;
  if (lively && m.projected && age < 0.26) slap(p, m);
  if (heavy) pool(p, m, size, wet, lively);
  const y = 8 + noise(m.seed, 0) * 6;
  // A stopped heap bulges sideways. A scrape combs out into streaks.
  const width = size + Math.abs(run);
  const brush = Math.abs(m.vx) > 227;
  const tall = (brush ? 45 + 26 * weight : 55 + 23 * weight) * spread;
  const squeeze = Math.sqrt(tall / width);
  p.print(
    brush ? 'skidmark' : 'splat',
    x + run * 0.5,
    y,
    width * squeeze,
    0,
    wet,
    side,
    squeeze,
  );
}

// The uppercut reaches the cheek 19.5% through the punch. Only a glove
// which actually reaches a grounded jaw can squeeze out more blood.
function thump(w: CrashFrame) {
  const a = w.show?.antics;
  if (!a || w.focusId !== w.headId) return 0;
  const t = (w.time - a.gloveAt) / CHEAP_SHOT_SPAN.glove;
  return ease((t - 0.08) / 0.115) * (1 - ease((t - 0.195) / 0.41));
}

function contact(b: BodyPose) {
  if (b.y + b.w + b.h < 0) return 0;
  const gap = Math.abs(b.y + artFoot(b.part, b.w, b.h, b.angle) - GROUND_Y);
  return 1 - ease(gap / 14);
}

// A bouncing jaw can tow the skin along the road. Its spring bottoms out
// at y=-31 to -37 depending on rotation. Once severed, the jaw's velocity
// no longer says anything about that second contact.
function dragging(w: CrashFrame) {
  const t = w.tumble;
  if (!t || t.tear.severed !== undefined || w.focusId !== w.headId) return 0;
  return 1 - ease((Math.abs(t.y + 34) - 3) / 8);
}

// The driver can stall or reverse while the wet flank still rolls.
// At walking speed squeeze a pool out with no invented slide.
function rolling(w: CrashFrame, flank: number) {
  return flank * ease((Math.abs(w.tumble?.spin ?? 0) - 0.35) / 1.5);
}

/** A bow wave under the moving piece. When the driver breaks free, only
 * the anchored skid remains. A wide shot still clears the painted face. */
export function rub(p: Players, w: CrashFrame, zoom: number) {
  if (w.show?.stomp) return;
  const vx = w.velocityX ?? 0;
  const speed = Math.abs(vx);
  const hit = thump(w);
  const flank = dragging(w);
  const roll = rolling(w, flank);
  if (speed < 64 && !hit && !roll) return;
  const b = controlledBody(w);
  if (!b) return;
  const jaw = contact(b);
  const kick = hit * jaw;
  const drag = Math.max(kick, Math.max(jaw, flank) * ease((speed - 64) / 131));
  const alpha = Math.max(roll, drag);
  if (alpha < 0.05) return;
  const x = b.x + (((w.tumble?.x ?? b.x) - b.x) * flank) / (jaw + flank);
  const side = vx < 0 ? -1 : 1;
  const width = Math.min(228, Math.max(124, 120 / zoom));
  const extent = width + Math.min(145, speed * 0.135);
  const pressure = (w.tumble?.tear.level ?? 1) + kick;
  const squash = Math.sqrt((57 + 14 * pressure) / extent);
  p.print(
    'skidmark',
    x - side * extent * 0.31,
    9,
    extent * squash,
    0,
    drag,
    side,
    squash,
  );
  p.print(
    'splat',
    x,
    6 + drag * 7,
    width * (0.67 + 0.06 * pressure),
    0,
    alpha,
    side,
    0.77,
  );
  if (kick > 0.04)
    p.print(
      'bloodCrown',
      b.x + width * 0.57,
      -8,
      (48 + width * 0.19) * kick,
      0.49,
      alpha * kick,
      1,
      0.8,
    );
}
