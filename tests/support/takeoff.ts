import assert from 'node:assert/strict';
import {
  act,
  jumpTarget,
  stepGame,
  type GameState,
} from '../../lib/game/simulation';

/** Run the course at held-button cadence. Return just before the next input
 * so the test can try a chord or a single button at full speed. */
export function gallopToStar(s: GameState) {
  assert.equal(s.phase, 'runup');
  for (let tick = 0; tick < 640; tick++) {
    if (tick % 18 === 0) act(s, 'primary');
    if (s.x >= jumpTarget(s).center) return;
    stepGame(s);
  }
  assert.fail('Gallop did not reach the centre of the takeoff window');
}
