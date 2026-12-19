import { PHYSICS, type GameState } from '../game-state';
import { smoothStep } from '../weather/clock';

// A long moon flight can carry ten seconds of upward momentum after the
// rider hits the ceiling. Bank in the current with changing gust lengths.
// Pull both the rider and her passengers up on a wing stroke. No extra
// score-plane crossing, re-entry reward or seconds of lift.
function bank(s: GameState) {
  const t = s.phaseTime;
  const gust = (s.seed % 31) * 0.38;
  const pulse = 3.47 * t + 0.53 * Math.sin(1.92 * t + gust);
  const glide = 0.53 + 0.47 * Math.sin(pulse + gust);
  const stroke =
    smoothStep(0.45, 0.295, s.flapPose) * smoothStep(0.12, 0.25, s.flapPose);
  const roll = s.flipActive ? Math.sin(Math.PI * s.flipProgress) : 0;
  return (glide + 0.29 * roll * (1 - glide)) * (1 - 0.98 * stroke);
}

/** A screen-space flight path for the foreground rig. At the top of a
 * short view, camera zoom can cancel almost the entire dive. Reserve
 * travel for it in the lane, then rejoin the real hoof before contact. */
export function rideCurrent(
  s: GameState,
  pivot: number,
  row: number,
  zoom: number,
  room: number,
  high: number,
) {
  if (!s.reactive || (s.contentVersion ?? 0) < 10) return pivot;
  const height = -s.y;
  const open = smoothStep(0.84, 1.6, s.phaseTime);
  // The impulse is instantaneous in the solver. Ease the rig through
  // that change or a late flap first jumps DOWN to the next trough.
  const press = smoothStep(0.27, 0.45, s.flapPose);
  const speed = s.vy + PHYSICS.flapLift * s.mod.flap * press;
  const sail = smoothStep(238, 311, height) * smoothStep(0, -42, speed);
  const wave = Math.min(0.104 * room, 57 * zoom, 54) * sail * bank(s);
  const dive = smoothStep(11, 58, height);
  const falling =
    high +
    Math.min(0.176 * room, 108 * zoom) *
      smoothStep(-PHYSICS.jetstreamAltitude, 56, height);
  const reach =
    pivot + Math.max(0, falling - pivot) * dive * open + wave * open;
  // The actor remains in contact range, even with wings, a visor or a
  // second turn amplified by the magnifier. Keep the original HUD clamp.
  return Math.max(pivot, Math.min(reach, row + 146 * zoom));
}
