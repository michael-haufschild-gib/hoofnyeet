import { clueAt } from '../catalogue/crowd-goals';
import { supportedStomp } from '../catalogue/wreck';
import { ARCHIVE_RATE, ROLLOUT_RATE } from '../catalogue/encores/link';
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
  if ((s.contentVersion ?? 0) >= 11) return ROLLOUT_RATE;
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
  return 1.04 + (ARCHIVE_RATE - 1.04) * smoothStep(0.024, 0.33, age);
}

/** Simulation seconds per second of play. Only alter the presentation
 * rate. Rapier's time step stays fixed across all frame rates. */
export function sceneRate(s: GameState) {
  const version = s.contentVersion ?? 0;
  if (!s.reactive || version < 10) return musicRate(s);
  if (s.failed) return 1.25;
  // Only the forces on the horse change the pace of a live flight or skid.
  // A clock ramp on every descent used to brake and accelerate the road.
  // YEET waits until the tick starts so both buttons can share one jump.
  // That first tick already belongs to the leap, just as it does for JUMP.
  const leaping = s.phase === 'runup' && s.special?.pending;
  switch (leaping ? 'approach' : s.phase) {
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
      return version >= 11 ? ROLLOUT_RATE : tumble(s.phaseTime);
    default:
      return 1;
  }
}

// Keep the impact and the sound attack on the sprint clock. Ease out only
// after the controls have closed and the souvenir has emerged. phaseTime
// advances every tick, even between two sampled crash frames on a slow phone.
function finishRate(s: GameState) {
  const rate = sceneRate(s);
  if (
    s.phase !== 'landing' ||
    s.failed ||
    !s.reactive ||
    (s.contentVersion ?? 0) < 10
  )
    return rate;
  const w = s.wreck;
  if (!w?.show?.stomp?.strike || w.jumpMiss) return rate;
  const age = s.phaseTime - w.show.stomp.strike.at;
  if (age <= 0.38 || age >= 1.02 || !supportedStomp(w) || clueAt(s))
    return rate;
  return rate * (1 - 0.41 * smoothStep(0.38, 0.46, age));
}

/** Choose the live presentation once per refresh. Recorded frames already
 * carry the sampled wall time. They need no second speed adjustment. */
export function paceFor(appearance: { reduced: boolean; gentle: boolean }) {
  return appearance.reduced || appearance.gentle ? sceneRate : finishRate;
}

/** The live performance, music and replay already share one wall clock.
 * Stamp the first sample of a new musical phrase exactly once. */
export function stampScore(s: GameState, wallTime: number) {
  if (!s.reactive || (s.contentVersion ?? 0) < 10) return;
  s.filmTime = wallTime;
  // SPECIAL has a two-hit soundtrack. Let the actor keep its rhythm
  // even when the scenery accelerates or a replay seeks through it.
  const cue = s.special?.cue;
  if (s.special && cue && cue.wallAt === undefined)
    s.special = { ...s.special, cue: { ...cue, wallAt: wallTime } };
  if (s.phase === 'flight' || s.phase === 'landing') s.musicStart ??= wallTime;
}

/** Horizontal metres per second for the paused scorecard. A rebound
 * travels even behind the distance record. The old cards measured only
 * the forward gain on the odometer. */
export function roadSpeed(s: GameState, frames: readonly GameState[]) {
  const now = s.filmTime;
  if (
    now === undefined ||
    s.phase !== 'landing' ||
    (s.contentVersion ?? 0) < 10
  )
    return;
  const w = s.wreck;
  if (w?.show?.rolling && w.velocityX !== undefined) {
    if (s.hitStop || w.settled || w.show.stomp?.strike) return 0;
    return Math.round((Math.abs(w.velocityX) * sceneRate(s)) / 10);
  }
  return forwardGain(s, frames, now);
}

function forwardGain(s: GameState, frames: readonly GameState[], now: number) {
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
  // The final sole earns a stop. A glancing impact, a blast or an arriving
  // passenger must never hold the whole picture in the middle of a roll.
  if (s.wreck?.show?.rolling && !s.wreck.show.stomp?.strike) return;
  if (
    seconds &&
    s.reactive &&
    s.phase === 'landing' &&
    s.wreck?.show?.bank?.state !== 'live'
  )
    s.hitStop = Math.max(s.hitStop, seconds);
}
