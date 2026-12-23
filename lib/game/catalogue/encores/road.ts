import type { actAt } from '../../acts/deluge';

/** A participant in the seeded travelling cast. */
export type Guest = ReturnType<typeof actAt>[0];

/** World pixel positions, seconds since the first landing. The point of
 * contact stays put when the camera and both bodies move away from it. */
interface Print {
  at: number;
  x: number;
  y: number;
  power: number;
}

/** The hit point on the prop and its unit normal into the struck body. A missing victim denotes a road bounce. */
export interface Rebound extends Print {
  drift: number;
  nx: number;
  ny: number;
  cx: number;
  cy: number;
  angle: number;
  victim?: number;
}

/** World motion in pixels, radians and seconds. The hit is recorded once. */
export interface Missile {
  role: Guest;
  index: number;
  at: number;
  size: number;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  hit?: Rebound;
}

/** World x coordinate and speed in px/s of the axle on its first contact tick. */
export interface WheelMark extends Print {
  axle: number;
  speed: number;
  victim: number;
}

/** Width in pixels and axle geometry as fractions of that width. */
export const VAN = { width: 252, front: 0.206, rear: -0.273, radius: 0.14 };

/** Continuous forward travel, the two independent prints and the recorded release time in seconds. */
export interface Chase {
  at: number;
  start: number;
  x: number;
  speed: number;
  bumper?: WheelMark;
  front?: WheelMark;
  rear?: WheelMark;
  release?: number;
  clear?: number;
}

/** The low bumper raises the front axle against whatever it catches.
 * Collision and drawing both use that same height in van widths. */
export function bumperLift(a: Chase, time: number) {
  if (!a.bumper) return 0;
  const t = time - a.bumper.at;
  const rise = Math.min(1, Math.max(0, t / 0.075));
  return 0.124 * rise * Math.min(1, Math.max(0, (0.29 - t) / 0.17));
}

/** An old film without this field still owns its original wing acts. */
export interface RoadFrame {
  van?: Chase;
  guest?: Missile;
}
