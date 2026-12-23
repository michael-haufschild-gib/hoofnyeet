import { PHYSICS, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { wingPose } from '../../crew/staging';

/** Fraction of the final approach, on the recorded arc. Use the drop from
 * the high point to estimate the last second of travel. Today's velocity
 * can change instantly on a wing or a ring, but altitude cannot. A rescue
 * therefore slows, stops or reverses the exit without a jump on a seek. */
export function descentProgress(s: GameState) {
  if (s.phase !== 'flight' || (s.contentVersion ?? 0) < 11) return 0;
  const peak = s.maxHeight * 10;
  if (!(peak > 0)) return 0;
  const speed = Math.sqrt(2 * PHYSICS.gravity * s.mod.gravity * peak);
  // A shallow arc still gets its full apex. On a slow moon the lower
  // third of the screen fills with scenery well before the strike.
  const span = Math.min(peak * 0.9, Math.max(218, speed * 0.93));
  return Math.max(0, 1 + Math.min(0, s.y) / span);
}

/** Slip off the back of the formation in boarding order. Only the
 * seated passenger and their prop move. The tap target stays put. */
export function peelOff(
  p: ReturnType<typeof wingPose>,
  index: number,
  descent: number,
  reduced: boolean,
) {
  const u = smoothStep(0.25 + 0.04 * index, 0.79 + 0.024 * index, descent);
  if (!u) return;
  if (reduced) {
    p.alpha *= 1 - u;
    return;
  }
  // They leave through the side of the picture, in full colour.
  p.alpha = u < 1 ? p.alpha : 0;
  const dx = (p.x + p.size * 0.5) * u * u;
  const dy = p.size * (0.27 * u - 0.33 * Math.sin(Math.PI * u));
  p.x -= dx;
  p.y += dy;
  p.angle -= 0.4 * u;
  p.propX -= dx;
  p.propY += dy;
}
