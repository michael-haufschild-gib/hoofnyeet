import { AIR_TIME } from '../data/takeoff';
import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';

// Only hand over to the spring for a jump that will actually land on it.
// The edge and centre are the same height, so the descent time is identical.
function sinceSpring(s: GameState) {
  const at = s.special?.armedAt ?? s.special?.cue?.armedAt;
  if (at === undefined || (s.contentVersion ?? 0) < 11) return -1;
  const age = (s.sceneTime ?? s.time) - at;
  if (s.phase === 'compression' || s.phase === 'flight') return age;
  if (s.phase !== 'approach' || s.launchSpan === undefined) return -1;
  const remaining = AIR_TIME - s.phaseTime;
  return Math.min(age, 0.52 - remaining);
}

/** Amount of the opening act dismissed by the spring performance.
 * A late press continues its fade through liftoff, including on a seek. */
export function openingFade(s: GameState) {
  return smoothStep(0, 0.37, sinceSpring(s));
}

/** The lens only pushes in during the approach and mattress compression.
 * A tap on the final tick still plays the gag without a sudden camera cut. */
export function springFocus(s: GameState) {
  const air = s.phase === 'flight' ? s.phaseTime : 0;
  return smoothStep(0, 0.49, sinceSpring(s) - air);
}

/** In portrait, make room for the timed strike while the horse is in the
 * air. Leave the whole stage for a miss. A still show never changes seats. */
export function shareSky(s: GameState, quiet: boolean) {
  if ((s.contentVersion ?? 0) < 11) return 0;
  if (quiet) return 1;
  if (s.phase === 'compression') return 1;
  if (s.phase === 'flight') return 1 - smoothStep(0.38, 0.86, s.phaseTime);
  return s.phase === 'approach' && s.launchSpan !== undefined
    ? smoothStep(0.02, 0.52, s.phaseTime)
    : 0;
}
