import { projecting } from './picture';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

function verdict(s: GameState) {
  const first = s.phase === 'flight' ? s.crew?.last : undefined;
  const elapsed = first ? s.phaseTime - first.at : -1;
  return {
    elapsed,
    returned: first?.points ? elapsed : -1,
    slip: first && !first.points ? elapsed : -1,
  };
}

/** A reel has one of two ends. Catch the first animal and the print bursts
 * into colour. Let them past, and the operator loses control of the reel. */
export function splice(s: GameState, still: boolean) {
  const airborne = s.phase === 'flight';
  const running = s.phase === 'runup';
  if (!projecting(s.phase)) return;
  if (airborne && s.phaseTime >= 2.76) return;
  const progress = s.phaseTime;
  const age = running ? progress : 3.8;
  const arrival = smoothStep(0, 0.52, age);
  const cover = smoothStep(0.25, 1.96, age);
  const aloft = airborne ? smoothStep(0.0, 0.63, progress) : 0;
  const { elapsed, slip, returned } = verdict(s);
  const t = still ? 0 : smoothStep(0.0, 0.91, returned);
  const lost = still ? 0 : 1.46 * smoothStep(0.0, 0.91, slip);
  const fade = 1 - smoothStep(still ? 0.0 : 0.71, 1.04, elapsed);
  const exit = 1 - smoothStep(0.77, 1.24, elapsed);
  return {
    arrival,
    cover,
    aloft,
    fade,
    punch: t,
    slip: lost,
    exit,
    returned,
    failed: slip,
  };
}
