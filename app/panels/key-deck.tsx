import {
  assignedAction,
  displayKey,
  type Bindings,
} from '@/lib/game/session/bindings';

const KEYS = [
  'ArrowLeft',
  'ArrowUp',
  'ArrowDown',
  'ArrowRight',
  'Space',
  ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => 'Key' + letter),
  ...Array.from('1234567890', (digit) => 'Digit' + digit),
];
const NAMES = { primary: 'Jump', special: 'Yeet', secondary: 'Run' };

function keyName(code: string, save: Bindings) {
  const owner = assignedAction(save, code);
  const label = displayKey(code, true);
  return owner ? label + ', ' + NAMES[owner] : label;
}

/** Touch alternatives use the same collision and commit paths as hardware.
 * The four arrows and Space always make up the first row. */
export function KeyDeck({
  save,
  name,
  error,
  collision,
  bind,
}: {
  save: Bindings;
  name: string;
  error: string;
  collision?: { code: string; message: string; button: string };
  bind: (code: string, confirmed?: boolean) => void;
}) {
  const message =
    collision?.message ?? (error || 'Press a key or tap one below');
  return (
    <div id="key-deck">
      <div className="key-decision" data-collision={!!collision || undefined}>
        <output id="key-message">{message}</output>
        {collision && (
          <button type="button" onClick={() => bind(collision.code, true)}>
            {collision.button}
          </button>
        )}
      </div>
      <fieldset className="key-grid" aria-label={'Keys for ' + name}>
        {KEYS.map((code) => (
          <button
            type="button"
            key={code}
            data-owner={assignedAction(save, code)}
            data-code={code}
            aria-label={keyName(code, save)}
            // Keep hardware capture on the card during a touch conflict.
            // Safari can otherwise move focus to the surrounding dialog.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => bind(code)}
          >
            {displayKey(code)}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
