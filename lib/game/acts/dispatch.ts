import type { GameState } from '../game-state';
import { actAt, STORM } from './deluge';

type Run = Pick<GameState, 'seed' | 'landing' | 'contentVersion' | 'failed'>;

/** One vehicle per run. The old flock of sheep used the very same van
 * in a sky scene. Those tickets now book a driver on the road instead. */
export function dispatch(s: Run) {
  if ((s.contentVersion ?? 0) < 11 || s.failed) return false;
  if (s.landing === 'mud' || s.landing === 'fence') return true;
  for (let i = 0; i < STORM.count; i++)
    if (actAt(s.seed, i)[0] === 'wool') return true;
  return false;
}
