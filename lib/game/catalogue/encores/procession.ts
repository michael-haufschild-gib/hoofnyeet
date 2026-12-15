import type { CarnageCue } from '../escalation';
import type { CrashFrame } from '../wreck';

// The lead goes slack beside the battens. Beyond that, take up the load
// smoothly, ending one horse and one wheel behind the moving wreck.
const SLACK = 120;
const STRETCH = 122;

/** Where a stage sound or splatter originates at the instant it fires. */
export function carriageX(
  origin: CarnageCue,
  focusX: number,
  time = origin.at,
) {
  if (origin.runout !== undefined) {
    // A motor for two seconds then a progressive brake. Once parked, stay
    // there even if a boost takes the camera a kilometre down the track.
    const age = Math.max(0, time - origin.at);
    const coast = Math.min(2.6, Math.max(0, age - 2));
    const distance = Math.min(age, 2) + coast * (1 - coast / 5.2);
    return origin.x + origin.runout * distance;
  }
  const gap = focusX - origin.x;
  const excess = Math.abs(gap) - SLACK;
  if (!origin.carriage || excess <= 0) return origin.x;
  const length = SLACK + (STRETCH * excess) / (STRETCH + excess);
  return focusX - Math.sign(gap) * length;
}

/**
 * The lens and all three acts use the same position between beats, including
 * on replay seeks. Never move a recorded cue or a real Rapier body.
 */
export function landingStage(
  wreck: CrashFrame,
): (CarnageCue & { travel?: number }) | undefined {
  const origin = wreck.carnage?.cues.find(
    (cue) => cue.kind === 'landing' && cue.stage === 0,
  );
  if (!origin?.carriage) return origin;
  const x = carriageX(origin, wreck.focusX, wreck.time);
  return { ...origin, x, travel: x - origin.x };
}
