import { noise } from '../catalogue/escalation';
import type { GameState } from '../game-state';

/** Measured in track pixels. Both sound and picture use the leading hoof. */
export const toe = 33;

/** Two different road crossings. Leave a clear stretch for the jump. */
export function crossing(seed: number, i: number) {
  return 327 + i * 326 + noise(seed, 273 + i) * 51;
}

/** A missed jump can sail right over a runner. For the approach, leave
 * the footprint at takeoff even as the camera follows the airborne pony. */
export function footprint(s: GameState) {
  const drift = s.phase === 'approach' ? s.vx * s.phaseTime : 0;
  return s.x - drift + toe;
}

/** Two jets reach the glass, once in the climb and once over the arc. */
export const gout = { rise: 0.94, fall: 2.7 };

/** No marks at all on Buttercup until she meets the first airborne obstacle. */
export function firstCut(s: GameState) {
  if (!s.launched) return false;
  return s.phase === 'flight'
    ? s.phaseTime >= gout.rise
    : s.phase === 'landing' || s.phase === 'results';
}
