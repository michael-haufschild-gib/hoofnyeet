import { goldBand } from '@/lib/game/catalogue/encores/runway';
import { type jumpTarget } from '@/lib/game/simulation';

type Target = ReturnType<typeof jumpTarget>;

/** Start and width as fractions of the full bar. */
export interface Stripe {
  left: number;
  width: number;
}

const green: Stripe = { left: 0.3, width: 0.4 };

/** Map a world position to the fraction the pupil has crossed the jump rail. */
export function jumpEye(x: number, { start, end }: Target) {
  return Math.max(
    0,
    Math.min(1, green.left + (green.width * (x - start)) / (end - start)),
  );
}

/** The slowest trot never reaches the perfect mark before hitting the
 * post. Clip gold to the launchable part of the gold band. */
export function jumpRail(x: number, gate: Target) {
  const band = goldBand(gate);
  const gold = band
    ? {
        left: jumpEye(band.left, gate),
        width:
          ((band.right - band.left) * green.width) / (gate.end - gate.start),
      }
    : null;
  return { green, gold, eye: jumpEye(x, gate) };
}
