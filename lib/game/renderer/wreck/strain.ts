import { smoothStep } from '../../weather/clock';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import {
  impactWeight,
  type CarnageCue,
  type ContactLoad,
} from '../../catalogue/escalation';

const REBOUND = 0.47;
const PRESS_PEAK = 0.067;
const PRESS_LEAD = 0.024;
const RECOIL_AT = 0.146;

function stroke(t: number, peak: number, tail: number) {
  return smoothStep(0, peak, t) * (1 - smoothStep(peak, tail, t));
}

function squash(age: number, weight: ContactLoad['grade'], boot?: true) {
  if (boot)
    return (
      0.84 * stroke(age + 0.016, 0.076, 0.29) -
      0.13 * stroke(age - 0.25, 0.078, 0.22)
    );

  const size = [0, 0.148, 0.394, 0.642][weight] ?? 0;
  const coil = stroke(age + PRESS_LEAD, PRESS_PEAK + PRESS_LEAD, 0.208);
  const recoil = stroke(age - RECOIL_AT, 0.084, 0.241);
  const settle = stroke(age - 0.308, 0.06, 0.162);
  return size * (coil - 0.32 * recoil + 0.102 * settle);
}

function attached(part: string) {
  return (
    part === 'straightLeg' ||
    part === 'tail' ||
    part === 'torso' ||
    part === 'skeletal-torso' ||
    part === 'offended-head' ||
    part === 'surprisedHead'
  );
}

// Only spread the first landing through the intact animal. A detached
// femur miles behind the wagon should no longer squash the horse.
function directLoad(w: CrashFrame, b: BodyPose, cue: CarnageCue) {
  // The neck softens a landing enough to read the mouth. A direct
  // cheek hit still bends it further, and the sole gets the full pancake.
  const face = b.id === w.headId && w.show?.antics && !cue.contact?.boot;
  if (cue.bodyId === b.id) return face ? 0.74 : 1;
  if (cue.propId === b.id) return -0.68;
  if (cue.contact?.rig && attached(b.part)) return face ? 0.58 : 0.94;
  return 0;
}

function linked(w: CrashFrame, b: BodyPose, cue: CarnageCue) {
  if (cue.contact?.boot) return 1;
  if (b.id !== w.headId && b.id !== w.focusId) return 0;
  if (cue.bodyId !== w.headId && cue.bodyId !== w.focusId) return 0;
  // The loose neck takes up the shock of a blow to the ribs.
  return w.show?.antics && b.id === w.headId ? 0.31 : 0.58;
}

function falloff(b: BodyPose, cue: CarnageCue) {
  const distance = Math.hypot(cue.x - b.x, cue.y - b.y);
  return (
    1 -
    (cue.contact?.boot
      ? smoothStep(48, 148, distance)
      : smoothStep(80, 195, distance))
  );
}

function stretch(
  b: BodyPose,
  cue: CarnageCue,
  c: ContactLoad,
  gain: number,
  age: number,
  share = 1,
) {
  const weight = impactWeight(c);
  const k = squash(age, weight, c.boot) * Math.abs(gain) * share;
  const sign = Math.sign(gain);
  const nx = c.nx * sign,
    ny = c.ny * sign;
  const cos = Math.cos(b.angle),
    sin = Math.sin(b.angle);
  const x = nx * cos + ny * sin,
    y = ny * cos - nx * sin;
  const reach = (Math.abs(x) * b.w + Math.abs(y) * b.h) * 0.5;
  const dist = (cue.x - b.x) * nx + (cue.y - b.y) * ny;
  const anchor =
    c.rig || c.boot
      ? Math.min(116, Math.max(0, dist))
      : Math.min(reach, Math.max(0, dist));
  const slip = Math.max(-1, Math.min(1, c.slide / 22));
  const drag =
    slip *
    share *
    stroke(age + 0.018, 0.114, 0.34) *
    (weight === 1 ? 0.31 : 0.19);
  return { x, y, k, drag, dx: nx * anchor * k, dy: ny * anchor * k };
}

// A second blow can reach the cheek while the first is still compressing
// the ribs. Pass the load across as it builds. Rotate the pressure axis
// so even opposite blows leave the skin at unit scale along the tangent.
function carryLanding(
  w: CrashFrame,
  b: BodyPose,
  cue: CarnageCue,
  age: number,
  next: Pose,
) {
  if (
    age >= PRESS_PEAK ||
    cue.at > 0.25 ||
    cue.contact?.rig ||
    cue.contact?.boot
  )
    return next;
  const first = w.carnage?.cues.find((c) => c.contact?.rig);
  if (!first?.contact || cue.at - first.at >= RECOIL_AT) return next;
  const gain = directLoad(w, b, first);
  if (!gain) return next;
  const from = stretch(b, first, first.contact, gain, w.time - first.at);
  if (!age) return from;
  return blend(from, next, smoothStep(0, PRESS_PEAK, age));
}

type Pose = ReturnType<typeof stretch>;

function blend(from: Pose, next: Pose, t: number, turn = t) {
  const angle =
    turn *
    Math.atan2(
      from.x * next.y - from.y * next.x,
      from.x * next.x + from.y * next.y,
    );
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const mix = (a: number, z: number) => a + (z - a) * t;
  return {
    x: from.x * c - from.y * s,
    y: from.y * c + from.x * s,
    k: mix(from.k, next.k),
    drag: mix(from.drag, next.drag),
    dx: mix(from.dx, next.dx),
    dy: mix(from.dy, next.dy),
  };
}

// A grazing transfer releases its friction as well as its pressure.
// Crossfade from any blow still underneath it so crossing the outer
// radius cannot toggle the previous dent on and off.
function response(w: CrashFrame, b: BodyPose, cue: CarnageCue, index: number) {
  const age = w.time - cue.at;
  if (!cue.contact || age < 0) return;
  const direct = directLoad(w, b, cue);
  const gain = direct || linked(w, b, cue);
  if (!gain) return;
  const share = direct ? 1 : falloff(b, cue);
  if (!share) return;
  const from = share < 1 ? pressure(w, b, index) : undefined;
  const hit = stretch(b, cue, cue.contact, gain, age, from ? 1 : share);
  const next = carryLanding(w, b, cue, age, hit);
  if (!from) return next;
  // A fully released dent no longer steers the pressure axis.
  const old = (1 - share) * (Math.abs(from.k) + Math.abs(from.drag));
  const fresh = share * (Math.abs(next.k) + Math.abs(next.drag));
  return blend(from, next, share, fresh / (old + fresh || 1));
}

function pressure(w: CrashFrame, b: BodyPose, end?: number): Pose | undefined {
  const cues = w.carnage?.cues;
  if (!cues) return;
  for (let i = (end ?? cues.length) - 1; i >= 0; i--) {
    const cue = cues[i];
    if (!cue || w.time - cue.at >= REBOUND) break;
    const pose = response(w, b, cue, i);
    if (pose) return pose;
  }
  return undefined;
}

/** An immutable pose yields the same pressure on any visit, even in reverse. */
export function strain(w: CrashFrame, b: BodyPose) {
  return pressure(w, b);
}

/** Bend a grid in the plane of collision. Let the middle bulge at right
 * angles to the blow. Friction pins the skin at the struck edge while the
 * mass above it keeps moving. Work in painted units before rotating back. */
export function buckle(
  points: Float32Array,
  uv: Float32Array,
  width: number,
  height: number,
  pose: Pose,
) {
  const { x, y, k, drag } = pose;
  const span = Math.max(0.001, Math.abs(x) * width + Math.abs(y) * height);
  const length = Math.min(width, height);
  for (let i = 0; i < uv.length; i += 2) {
    const u = ((uv[i] ?? 0) - 0.5) * width;
    const v = ((uv[i + 1] ?? 0) - 0.5) * height;
    const depth = x * u + y * v;
    const d = depth / span;
    const belly = 0.91 - 1.92 * d * d;
    const cheek = d + 0.5;
    const shear =
      (y * u - x * v) * (1 + k * belly) - drag * length * cheek * cheek;
    const packed = depth * (1 - k);
    points[i] = (x * packed + y * shear) / width;
    points[i + 1] = (y * packed - x * shear) / height;
  }
}
