import { smoothStep } from '../../weather/clock';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import type { CarnageCue, ContactLoad } from '../../catalogue/escalation';

const REBOUND = 0.47;

function stroke(t: number, peak: number, tail: number) {
  return smoothStep(0, peak, t) * (1 - smoothStep(peak, tail, t));
}

function squash(age: number, c: ContactLoad) {
  if (c.boot)
    return (
      0.84 * stroke(age + 0.016, 0.076, 0.29) -
      0.13 * stroke(age - 0.25, 0.078, 0.22)
    );

  const size = [0, 0.148, 0.394, 0.642][c.grade] ?? 0;
  const coil = stroke(age + 0.024, 0.091, 0.208);
  const recoil = stroke(age - 0.146, 0.084, 0.241);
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
function coupling(w: CrashFrame, b: BodyPose, cue: CarnageCue) {
  if (cue.bodyId === b.id) {
    // Leave room to read the expression on a hard cheek hit.
    // The sole still gets the full pancake, as does the rest of the rig.
    if (b.id === w.headId && w.show?.antics && !cue.contact?.boot) return 0.74;
    return 1;
  }
  if (cue.propId === b.id) return -0.68;
  if (cue.contact?.boot)
    return 1 - smoothStep(48, 148, Math.hypot(b.x - cue.x, b.y - cue.y));

  if (cue.contact?.rig && attached(b.part)) return 0.94;
  return linked(w, b, cue);
}

function linked(w: CrashFrame, b: BodyPose, cue: CarnageCue) {
  if (b.id !== w.headId && b.id !== w.focusId) return 0;
  if (cue.bodyId !== w.headId && cue.bodyId !== w.focusId) return 0;
  // The loose neck takes up the shock of a blow to the ribs. Let it
  // bounce with the impact without stamping a second full dent.
  const transfer = w.show?.antics && b.id === w.headId ? 0.31 : 0.58;
  return (
    (1 - smoothStep(80, 195, Math.hypot(cue.x - b.x, cue.y - b.y))) * transfer
  );
}

function stretch(
  b: BodyPose,
  cue: CarnageCue,
  c: ContactLoad,
  gain: number,
  age: number,
) {
  const k = squash(age, c) * Math.abs(gain);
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
    slip * stroke(age + 0.018, 0.114, 0.34) * (c.grade === 1 ? 0.31 : 0.19);
  return { x, y, k, drag, dx: nx * anchor * k, dy: ny * anchor * k };
}

/** An immutable pose yields the same pressure on any visit, even in reverse. */
export function strain(w: CrashFrame, b: BodyPose) {
  const cues = w.carnage?.cues;
  if (!cues) return;
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (!cue || w.time - cue.at >= REBOUND) break;
    const age = w.time - cue.at;
    if (!cue.contact || age < 0) continue;
    const gain = coupling(w, b, cue);
    if (gain) return stretch(b, cue, cue.contact, gain, age);
  }
  return undefined;
}

/** Bend a grid in the plane of collision. Let the middle bulge at right
 * angles to the blow. Friction pins the skin at the struck edge while the
 * mass above it keeps moving. Work in painted units before rotating back. */
export function buckle(
  points: Float32Array,
  uv: Float32Array,
  width: number,
  height: number,
  pose: NonNullable<ReturnType<typeof strain>>,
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
