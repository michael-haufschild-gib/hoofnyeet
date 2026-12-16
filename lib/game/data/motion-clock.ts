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

/** The live bounce window stays on beat even through simultaneous impacts. */
export function applyImpactFreeze(s: GameState, seconds?: number) {
  if (
    seconds &&
    s.reactive &&
    s.phase === 'landing' &&
    s.wreck?.show?.bank?.state !== 'live'
  )
    s.hitStop = Math.max(s.hitStop, seconds);
}
