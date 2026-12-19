import { alternateKey, type Bindings } from './bindings';
import type { PlayInput } from './model';
import { act, STEP, type Action, type GameState } from '../simulation';

type Mode = { assisted: boolean; contentVersion?: number };

/** Today's controls allow a held key, mouse button or thumb. A shared
 * course from before that change keeps its original pointer rules. */
export function holdRun(run: Mode | null) {
  return !run || (run.contentVersion ?? 0) >= 9 || run.assisted;
}

interface Runner {
  state: GameState;
  save: Bindings;
  held: ReadonlySet<string>;
  run: Mode | null;
  lastGallop: number;
  playInput?: PlayInput;
}

/** A fresh Run can start during any countdown, even on a Quick retry.
 * The last runway input chooses the directions for the rest of the ride. */
export function ride(c: Runner, action: Action, via: PlayInput) {
  const { state } = c;
  const running = state.phase === 'runup';
  if (running || (state.phase === 'countdown' && action === 'primary'))
    c.playInput = via;
  if (running && action === 'primary') c.lastGallop = state.time;
  act(state, action);
}

/** Holding Run is equivalent to a fresh tap every 18 physics ticks.
 * Follow the player's key binding. Auto-repeat from the OS never drives
 * the game, and no held input crosses into flaps, kicks or rebounds.
 */
export function gallop(c: Runner) {
  const { state, held } = c;
  if (state.phase !== 'runup' || state.paused) return;
  // A single first press can arrive before GO. Stamp it here too, so a
  // held finger waits a full stride before it starts to repeat.
  if (state.firstRun !== 'queued') {
    if (!held.size || state.time - c.lastGallop < 17.5 * STEP) return;
    if (!holdingRun(c)) return;
  }
  act(state, 'primary');
  c.lastGallop = state.time;
}

function holdingRun(c: Runner) {
  if (c.held.has(c.save.secondaryKey)) return true;
  const letter = alternateKey(c.save, 'secondary');
  if (letter && c.held.has(letter)) return true;
  if (!holdRun(c.run)) return false;
  for (const id of c.held) if (id.endsWith('-primary')) return true;
  return false;
}
