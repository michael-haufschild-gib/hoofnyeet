import {
  bumperLift,
  VAN,
  type Chase,
  type WheelMark,
} from '../../catalogue/encores/road';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';

/** The bumper starts to fold the rig. The two tyre loads keep the body
 * on the road until the back wheel clears. Rewinds read the same curve. */
export function compression(w: CrashFrame) {
  const a = w.road?.van;
  const start = a?.bumper ?? a?.front;
  if (!a || !start || start.victim !== w.focusId) return 0;
  const t = w.time;
  const free = a.release ?? a.clear;
  const held = free === undefined ? 1 : 1 - smoothStep(0, 0.132, t - free);
  const nose = 0.32 * smoothStep(0, 0.065, t - start.at);
  const wheel = (mark?: WheelMark) =>
    mark
      ? smoothStep(0, 0.061, t - mark.at) *
        (1 - 0.43 * smoothStep(0.1, 0.235, t - mark.at))
      : 0;
  return (nose + 0.68 * Math.max(wheel(a.front), wheel(a.rear))) * held;
}

/** Wheel height above the road in van widths, including the initial bumper lift. */
export function axleLoad(
  a: Chase,
  w: CrashFrame,
  fraction: number,
  mark?: WheelMark,
) {
  const bumper = fraction > 0 ? bumperLift(a, w.time) : 0;
  if (!mark) return bumper;
  const dx = (a.x - w.focusX) / VAN.width + fraction;
  const t = w.time - mark.at;
  const rise = smoothStep(0, 0.055, t);
  const rubber = 1 - smoothStep(0.065, 0.341, Math.abs(dx));
  const bounce = t < 0.52 ? 0.016 * Math.sin(34 * t) * (1 - t / 0.52) : 0;
  return Math.max(
    bumper,
    rise * (rubber * (0.11 + 0.039 * mark.power) + bounce),
  );
}
