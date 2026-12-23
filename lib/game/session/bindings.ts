import type { Action, Control, GameState } from '../game-state';

/** Physical positions. A map read from an old incident may have no centre key. */
export interface Bindings {
  primaryKey: string;
  secondaryKey: string;
  specialKey?: string;
}

/** One position in the saved, phase-independent keyboard map. */
export type Binding = keyof Bindings;
/** Which default key family was used most recently. */
export type KeyPair = 'arrows' | 'letters';

/** Display choices only. Reference screens show both aliases. */
export interface KeyHint {
  runway?: boolean;
  pair?: KeyPair;
}

/** Revision two recorded intentional Space and Up choices. Three adds SPECIAL. */
export const DEFAULT_KEYS = {
  primaryKey: 'ArrowLeft',
  secondaryKey: 'ArrowRight',
  specialKey: 'ArrowUp',
  bindingRevision: 3,
} as const;

/** Saved positions for each action after the runway. */
export const CONTROL_KEY = {
  primary: 'primaryKey',
  secondary: 'secondaryKey',
  special: 'specialKey',
} as const;

const LETTER = {
  primary: 'KeyA',
  secondary: 'KeyD',
  special: 'KeyW',
};

/** The last standard key chooses the legend without changing accepted keys. */
export function keyPair(code: string): KeyPair | undefined {
  if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp')
    return 'arrows';
  if (code === 'KeyA' || code === 'KeyD' || code === 'KeyW') return 'letters';
  return;
}

/** Narrow an arbitrary preference to one of the three key assignments. */
export function isBinding(field: string): field is Binding {
  return (
    field === 'primaryKey' || field === 'secondaryKey' || field === 'specialKey'
  );
}

/** Printable, single physical keys. Keep native shortcuts and IME input intact. */
export function isBindingCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(
      value,
    )
  );
}

/** A complete map has three distinct usable keys, in addition to any aliases. */
export function validBindings(keys: Bindings): keys is Required<Bindings> {
  const codes = [keys.primaryKey, keys.secondaryKey, keys.specialKey];
  return codes.every(isBindingCode) && new Set(codes).size === 3;
}

function explicit(keys: Bindings, code: string): Control | undefined {
  if (keys.primaryKey === code) return 'primary';
  if (keys.secondaryKey === code) return 'secondary';
  if (keys.specialKey === code) return 'special';
  return;
}

/** A deliberate assignment always wins over a button's alternate letter. */
export function alternateKey(keys: Bindings, action: Control) {
  const field = CONTROL_KEY[action];
  const letter = LETTER[action];
  if (keys[field] !== DEFAULT_KEYS[field] || explicit(keys, letter)) return;
  return letter;
}

/** Translate an outer pad's side to its action, or vice versa, at takeoff. */
export function outerPad(action: Action, runway = false): Action {
  if (!runway) return action;
  return action === 'primary' ? 'secondary' : 'primary';
}

/** The runway reverses the outer actions while SPECIAL stays in the middle. */
export function padSide(action: Control, runway = false): Control {
  return action === 'special' ? action : outerPad(action, runway);
}

/** Maintain the runway layout through a missed jump or the countdown.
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
): Control | undefined {
  const chosen = explicit(keys, code);
  if (chosen) return padSide(chosen, runway);
  if (code === alternateKey(keys, 'primary')) return padSide('primary', runway);
  if (code === alternateKey(keys, 'secondary'))
    return padSide('secondary', runway);
  if (code === alternateKey(keys, 'special')) return 'special';
  return;
}

/** A reason to keep listening for a different key, or null for a usable code. */
export function bindingIssue(save: Bindings, binding: Binding, code: unknown) {
  if (!isBindingCode(code)) return 'unsupported';
  const owner = assignedAction(save, code);
  return owner && CONTROL_KEY[owner] !== binding ? 'duplicate' : null;
}

/** The settings UI confirms any collision before committing this whole map.
 * Taking a letter shortcut leaves its owner's physical arrow intact. */
export function rebind(keys: Required<Bindings>, field: Binding, code: string) {
  const { primaryKey, secondaryKey, specialKey } = keys;
  const next = { primaryKey, secondaryKey, specialKey };
  const other = explicit(keys, code);
  if (other) next[CONTROL_KEY[other]] = keys[field];
  next[field] = code;
  return next;
}

// Apply the old default migration before reserving a third key. Revision
// two players who intentionally selected Up or Space must keep that choice.
function savedPair(raw: Record<string, unknown>) {
  const old =
    typeof raw.bindingRevision !== 'number' || raw.bindingRevision < 2;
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
  if (primaryKey !== secondaryKey) return { primaryKey, secondaryKey };
  // One field is missing or malformed, and the other player-chosen key
  // already occupies its normal default. Keep the deliberate remap.
  return {
    primaryKey: DEFAULT_KEYS.secondaryKey,
    secondaryKey: DEFAULT_KEYS.primaryKey,
  };
}

/** Prefer the two SPECIAL defaults, then a free Space if both were remapped. */
export function savedKeys(raw: Record<string, unknown>): Required<Bindings> {
  const { primaryKey, secondaryKey } = savedPair(raw);
  const candidates = [
    raw.specialKey,
    DEFAULT_KEYS.specialKey,
    LETTER.special,
    'Space',
  ];
  for (const specialKey of candidates) {
    if (!isBindingCode(specialKey)) continue;
    if (specialKey === primaryKey || specialKey === secondaryKey) continue;
    return { primaryKey, secondaryKey, specialKey };
  }
  return DEFAULT_KEYS;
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

/** Compact key cap, optionally spelling out a single arrow in words. */
export function displayKey(code: string, words = false) {
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const arrow = ARROW_LABELS[code];
  if (arrow) return words ? code.slice(5) : arrow;
  return code.replace(/^Key|^Digit/, '');
}

/** Reference labels show both defaults. Live labels follow the last family. */
export function keyLabel(
  keys: Bindings,
  action: Control,
  { runway = false, pair, words }: KeyHint & { words?: boolean } = {},
) {
  const side = padSide(action, runway);
  const code = keys[CONTROL_KEY[side]];
  if (!code) return '';
  const letter = alternateKey(keys, side);
  if (letter) return pairedLabel(displayKey(code), letter, pair);
  return displayKey(code, words);
}
