import type { Action, GameState } from '../game-state';

/** Two independent physical keys. The default arrows also accept A and D. */
export interface Bindings {
  primaryKey: string;
  secondaryKey: string;
}

/** The two ways to use the default keyboard controls. */
export type KeyPair = 'arrows' | 'letters';

/** Display choices only. Reference screens show both aliases. */
export interface KeyHint {
  runway?: boolean;
  pair?: KeyPair;
}

/** A real press chooses the prompt, without changing any accepted key. */
export function keyPair(code: string): KeyPair | undefined {
  if (code === 'ArrowLeft' || code === 'ArrowRight') return 'arrows';
  if (code === 'KeyA' || code === 'KeyD') return 'letters';
  return;
}

/** Saved field for each of the two actions. */
export type Binding = keyof Bindings;

/** Revision 2 distinguishes intentional remaps from the old Space / Up defaults. */
export const DEFAULT_KEYS = {
  primaryKey: 'ArrowLeft',
  secondaryKey: 'ArrowRight',
  bindingRevision: 2,
} as const;

/** True for key codes the game can save, display and restore. */
export function isBindingCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z])$/.test(value)
  );
}

/** A saved assignment always wins over the other button's alternate letter. */
export function alternateKey(keys: Bindings, action: Action) {
  if (action === 'primary')
    return keys.primaryKey === DEFAULT_KEYS.primaryKey &&
      keys.secondaryKey !== 'KeyA'
      ? 'KeyA'
      : undefined;
  return keys.secondaryKey === DEFAULT_KEYS.secondaryKey &&
    keys.primaryKey !== 'KeyD'
    ? 'KeyD'
    : undefined;
}

/** The simulation records RUN as primary and JUMP as secondary. Convert
 * between those actions and fixed left/right positions on every device. */
export function padSide(action: Action, runway = false) {
  if (!runway) return action;
  return action === 'primary' ? 'secondary' : 'primary';
}

/** Keep RUN on the right for the countdown and a recoverable false start.
 * A committed leap changes the pads to BUCK and BITE immediately. */
export function runwayKeys(game: Pick<GameState, 'phase' | 'launchSpan'>) {
  return (
    game.phase === 'runup' ||
    game.phase === 'countdown' ||
    ((game.phase === 'approach' || game.phase === 'compression') &&
      game.launchSpan === undefined)
  );
}

/** Physical key shared by the practice chicken, live presses and held gallop. */
export function assignedAction(
  keys: Bindings,
  code: string,
  runway = false,
): Action | undefined {
  if (code === keys.primaryKey || code === alternateKey(keys, 'primary'))
    return padSide('primary', runway);
  if (code === keys.secondaryKey || code === alternateKey(keys, 'secondary'))
    return padSide('secondary', runway);
  return;
}

/** Upgrade each former default while keeping custom keys, even if the other
 * action already owns the new arrow. Invalid duplicates reset as a pair. */
export function savedKeys(raw: Record<string, unknown>): Bindings {
  const old = raw.bindingRevision !== DEFAULT_KEYS.bindingRevision;
  const first = raw.primaryKey;
  const second = raw.secondaryKey;
  if (first === second) return DEFAULT_KEYS;
  const primaryKey =
    !isBindingCode(first) ||
    (old && first === 'Space' && second !== DEFAULT_KEYS.primaryKey)
      ? DEFAULT_KEYS.primaryKey
      : first;
  const secondaryKey =
    !isBindingCode(second) ||
    (old && second === 'ArrowUp' && first !== DEFAULT_KEYS.secondaryKey)
      ? DEFAULT_KEYS.secondaryKey
      : second;
  return primaryKey === secondaryKey
    ? DEFAULT_KEYS
    : { primaryKey, secondaryKey };
}

const ARROW_LABELS: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

function pairedLabel(arrow: string, alias: string, pair?: KeyPair) {
  const letter = alias.slice(3);
  if (pair === 'letters') return letter;
  return pair === 'arrows' ? arrow : arrow + ' / ' + letter;
}

/** Show both choices until a player picks a pair. A remapped key always
 * wins, even if the other side still has its default alias. */
export function keyLabel(
  keys: Bindings,
  action: Action,
  { runway = false, pair, words }: KeyHint & { words?: boolean } = {},
) {
  const side = padSide(action, runway);
  const code = side === 'primary' ? keys.primaryKey : keys.secondaryKey;
  const letter = alternateKey(keys, side);
  const symbol = ARROW_LABELS[code] ?? code.replace(/^Key|^Digit/, '');
  if (letter) return pairedLabel(symbol, letter, pair);
  return words ? code.replace(/^Arrow|^Key/, '') : symbol;
}
