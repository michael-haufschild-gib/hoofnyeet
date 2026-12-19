import { ROLLOUT_RATE } from '../catalogue/encores/link';
import { TRACK, type GameState } from '../game-state';
import { smoothStep } from '../weather/clock';

/** Earlier invitations and unpaced archive frames use their original
 * music and physics clock. A live stage has its own real-time band. */
export function musicRate(s: GameState) {
  if (s.filmTime !== undefined || (s.contentVersion ?? 0) < 9 || s.failed)
    return 1;
  if (s.phase === 'flight') return 0.94;
  return s.phase === 'landing' && s.wreck?.show?.bank?.state === 'live'
    ? 0.94
    : 1;
}

function airtime(s: GameState) {
  // Read the launch recoil at normal speed. Give galloping clouds and a
  // long moon jump a faster middle and the last few metres a big windup.
  const ascent = smoothStep(0.08, 0.86, s.phaseTime);
  const sail = 1.58 + 0.35 * smoothStep(3.5, 7.2, s.phaseTime);
  const dive = s.vy > 0 ? smoothStep(0, 118, -s.y) : 1;
  return 1.04 + (sail - 1.04) * ascent * dive;
}

// Carry the descent straight through contact. Once the first squash has
// uncoiled the entire set keeps one speed. Cashing in a bounce must never
// fast-forward the ground, the judges or the loose legs along with it.
function tumble(age: number) {
  return 1.04 + (ROLLOUT_RATE - 1.04) * smoothStep(0.024, 0.33, age);
}

/** Simulation seconds per second of play. Only alter the presentation
 * rate, never Rapier's time step, and ease off before every big impact. */
export function sceneRate(s: GameState) {
  if (!s.reactive || (s.contentVersion ?? 0) < 10) return musicRate(s);
  if (s.failed) return 1.25;
  switch (s.phase) {
    case 'countdown':
      return 1.52;
    case 'runup':
      return 1.63 - 0.58 * smoothStep(0.46, 0.74, s.x / TRACK.trampoline);
    case 'approach':
      return 1.33;
    case 'compression':
      return 1.22;
    case 'flight':
      return airtime(s);
    case 'landing':
      return tumble(s.phaseTime);
    default:
      return 1;
  }
}

/** The live performance, music and replay already share one wall clock.
 * Stamp the first sample of a new musical phrase exactly once. */
export function stampScore(s: GameState, wallTime: number) {
  if (!s.reactive || (s.contentVersion ?? 0) < 10) return;
  s.filmTime = wallTime;
  if (s.phase === 'flight' || s.phase === 'landing') s.musicStart ??= wallTime;
}

/** Recent forward gain on the clock the player sees. Ignore wheelspin
 * against a wall and negative travel that never counted on the odometer.
 * Only read the short tail already sampled by the session. */
export function roadSpeed(s: GameState, frames: readonly GameState[]) {
  const now = s.filmTime;
  if (
    now === undefined ||
    s.phase !== 'landing' ||
    (s.contentVersion ?? 0) < 10
  )
    return;
  for (let i = frames.length - 1; i >= 0; i--) {
    const prev = frames[i];
    if (!prev || prev.phase !== 'landing') break;
    const span = now - prev.time;
    if (span >= 0.1)
      return Math.max(0, Math.round((s.distance - prev.distance) / span));
  }
  return Math.round(
    (sceneRate(s) * Math.max(0, s.wreck?.velocityX ?? s.vx)) / 10,
  );
}

/** Replays can interpolate or seek between fixed samples. */
export function musicTime(s: GameState) {
  if (s.filmTime === undefined) return;
  return s.sceneTime === undefined ? s.filmTime : s.time;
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
