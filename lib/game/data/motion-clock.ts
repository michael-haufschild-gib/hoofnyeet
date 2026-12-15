import type { GameState } from '../game-state';

/** Simulation seconds per second of film. Keep the original tempo for the
 * approach, cutaways and archived challenges. Hit stop holds the pose for
 * a real-time interval without changing the pitch of the band. */
export function sceneRate(s: GameState) {
  if ((s.contentVersion ?? 0) < 9 || s.failed) return 1;
  if (s.phase === 'flight') return 0.94;
  return s.phase === 'landing' && s.wreck?.show?.bank?.state === 'live'
    ? 0.94
    : 1;
}
