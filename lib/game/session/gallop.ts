import { act, STEP, type GameState } from '../simulation';

type Mode = { assisted: boolean; contentVersion?: number };

/** Today's controls allow a held key, mouse button or thumb. A shared
 * course from before that change keeps its original pointer rules. */
export function holdRun(run: Mode | null) {
  return !run || (run.contentVersion ?? 0) >= 9 || run.assisted;
}

interface Runner {
  state: GameState;
  save: { primaryKey: string };
  held: ReadonlySet<string>;
  run: Mode | null;
  lastGallop: number;
}

/** Holding Run is equivalent to a fresh tap every 18 physics ticks.
 * Follow the player's key binding. Auto-repeat from the OS never drives
 * the game, and no held input crosses into flaps, kicks or rebounds.
 */
export function gallop(c: Runner) {
  const { state, held } = c;
  if (state.phase !== 'runup' || state.paused || !held.size) return;
  if (state.time - c.lastGallop < 17.5 * STEP) return;
  if (!held.has(c.save.primaryKey) && !holdingPad(c)) return;
  act(state, 'primary');
  c.lastGallop = state.time;
}

function holdingPad(c: Runner) {
  if (!holdRun(c.run)) return false;
  for (const id of c.held) if (id.endsWith('-primary')) return true;
  return false;
}
