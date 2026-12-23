import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Pencil, RotateCcw, Undo2 } from 'lucide-react';
import {
  assignedAction,
  CONTROL_KEY,
  DEFAULT_KEYS,
  displayKey,
  keyLabel,
  rebind,
  type Binding,
  type Bindings,
} from '@/lib/game/session/bindings';
import { isReservedKey, remapIntent } from '@/lib/game/session/session-input';
import type { SaveData } from '@/lib/game/storage';
import type { ControllerRef } from '../screens/types';
import { ControlArt } from '../screens/control-hint';
import { KeyDeck } from './key-deck';

type MapKeys = Required<Bindings>;
interface Editor {
  save: SaveData;
  remap: Binding | null;
  onRemap: (next: Binding | null) => void;
  controller: ControllerRef;
}

const POSITIONS = ['primary', 'special', 'secondary'] as const;
const NAMES = { primary: 'Jump', special: 'Yeet', secondary: 'Run' };
const SIDES = { primary: 'Left', special: 'Middle', secondary: 'Right' };
const ROLES = {
  primary: 'Flap · Bounce',
  special: 'Stunt · Splat',
  secondary: 'Trick · Power',
};
const PROFILE = {
  'J I L': { primaryKey: 'KeyJ', specialKey: 'KeyI', secondaryKey: 'KeyL' },
  '1 2 3': {
    primaryKey: 'Digit1',
    specialKey: 'Digit2',
    secondaryKey: 'Digit3',
  },
};

function snapshot({ primaryKey, specialKey, secondaryKey }: MapKeys) {
  return { primaryKey, specialKey, secondaryKey };
}

function matches(a: MapKeys, b: MapKeys) {
  return POSITIONS.every(
    (action) => a[CONTROL_KEY[action]] === b[CONTROL_KEY[action]],
  );
}

function ownerOf(binding: Binding) {
  return (
    POSITIONS.find((action) => CONTROL_KEY[action] === binding) ?? 'primary'
  );
}

function conflict(save: MapKeys, binding: Binding, code: string) {
  const owner = assignedAction(save, code);
  if (!owner || CONTROL_KEY[owner] === binding) return;
  const current = save[CONTROL_KEY[owner]];
  const other = NAMES[owner];
  const label = displayKey(code);
  if (current === code)
    return {
      code,
      message:
        other +
        ' uses ' +
        label +
        '. Swap with ' +
        NAMES[ownerOf(binding)] +
        '?',
      button: 'Swap keys',
    };
  return {
    code,
    message:
      label +
      ' also triggers ' +
      other +
      '. ' +
      other +
      ' keeps ' +
      displayKey(current) +
      '.',
    button: 'Use ' + label,
  };
}

function focusCard(field: Editor['remap'], focus: boolean) {
  if (field && focus)
    document.getElementById('map-' + field)?.focus({ preventScroll: true });
}

function useEditor({ save, remap, onRemap, controller }: Editor) {
  const [notice, report] = useState('');
  const [collision, warn] = useState<ReturnType<typeof conflict>>();
  const [undo, backup] = useState<MapKeys>();
  function select(field: Editor['remap'], focus = true) {
    onRemap(field);
    report('');
    warn(undefined);
    const position = field ?? remap;
    focusCard(position, focus);
  }
  function commit(next: MapKeys, message: string) {
    if (!matches(save, next)) {
      controller.current?.setBindings(next);
      backup(snapshot(save));
    }
    select(null);
    report(message);
  }
  function bind(code: string, confirmed = false) {
    if (!remap) return;
    const duplicate = conflict(save, remap, code);
    if (duplicate && !confirmed) {
      warn(duplicate);
      report('');
      return;
    }
    const next = rebind(save, remap, code);
    const action = ownerOf(remap);
    commit(next, NAMES[action] + ' uses ' + keyLabel(next, action));
  }
  function cancel() {
    select(null);
  }
  function unsupported() {
    warn(undefined);
    report('Use a letter, number, arrow or Space.');
  }
  function restore() {
    if (!undo) return;
    commit(undo, 'Previous keys restored');
    backup(undefined);
  }
  return {
    select,
    commit,
    bind,
    cancel,
    unsupported,
    notice,
    collision,
    undo,
    restore,
  };
}

type Driver = ReturnType<typeof useEditor>;

function capturePress(
  e: KeyboardEvent<HTMLButtonElement>,
  { save, remap }: Editor,
  driver: Driver,
) {
  if (!remap || e.currentTarget.dataset.binding !== remap) return;
  if (e.code === 'Tab') return driver.select(null, false);
  const intent = remapIntent(save, remap, e.nativeEvent);
  if (intent === 'pass') return;
  e.preventDefault();
  e.stopPropagation();
  if (intent === 'repeat') return;
  if (intent === 'cancel') return driver.cancel();
  if (driver.collision && e.code === 'Enter')
    return driver.bind(driver.collision.code, true);
  if (intent === 'unsupported') return driver.unsupported();
  driver.bind(e.code);
}

// A press can still trigger the original button when Space is released.
function useCapture(editor: Editor, driver: Driver) {
  const space = useRef(false);
  return {
    onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      if (e.code === 'Space' && e.repeat && space.current) e.preventDefault();
      else capturePress(e, editor, driver);
      if (e.code === 'Space' && !e.repeat) space.current = e.defaultPrevented;
    },
    onKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
      if (e.code !== 'Space' || !space.current) return;
      space.current = false;
      e.preventDefault();
    },
  };
}

function Cards({ editor, driver }: { editor: Editor; driver: Driver }) {
  const events = useCapture(editor, driver);
  return (
    <div className="remap-buttons">
      {POSITIONS.map((action) => {
        const binding = CONTROL_KEY[action];
        const selected = editor.remap === binding;
        const keys = keyLabel(editor.save, action);
        return (
          <button
            type="button"
            key={action}
            id={'map-' + binding}
            data-binding={binding}
            aria-label={'Change ' + NAMES[action] + ' key, ' + keys}
            aria-pressed={selected}
            aria-controls={selected ? 'key-deck' : undefined}
            aria-describedby={selected ? 'key-message' : undefined}
            onClick={() => driver.select(selected ? null : binding)}
            {...events}
          >
            <span className="key-heading">
              <span className="key-art">
                <ControlArt side={action} />
              </span>
              <b>{NAMES[action]}</b>
            </span>
            <small>{ROLES[action]}</small>
            <span className="key-tray">
              <kbd>{keys}</kbd>
              <Pencil size={15} strokeWidth={3} aria-hidden="true" />
            </span>
            <small className="mouse-key">{SIDES[action]} click</small>
          </button>
        );
      })}
    </div>
  );
}

function QuickSets({ driver, save }: { driver: Driver; save: MapKeys }) {
  return (
    <div className="quick-sets">
      {driver.undo ? (
        <button type="button" onClick={driver.restore}>
          <Undo2 size={16} aria-hidden="true" />
          Undo
        </button>
      ) : (
        <span>One hand</span>
      )}
      {Object.entries(PROFILE).map(([name, keys]) => (
        <button
          type="button"
          key={name}
          aria-pressed={matches(save, keys)}
          aria-label={'Use ' + name + ' layout'}
          onClick={() => driver.commit(keys, 'Using ' + name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function useDock(remap: Editor['remap']) {
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (remap) dock.current?.scrollIntoView({ block: 'nearest' });
  }, [remap]);
  return dock;
}

/** Direct hardware capture and an equivalent touch keyboard. A collision
 * always previews its consequence before committing the whole map at once. */
export function KeyPicker(editor: Editor) {
  const { remap, save } = editor;
  const driver = useEditor(editor);
  const name = remap ? NAMES[ownerOf(remap)] : '';
  const dock = useDock(remap);
  return (
    <div
      className="key-picker"
      data-editing={remap ?? undefined}
      ref={dock}
      onKeyDownCapture={(e) => {
        if (remap && e.key === 'Escape' && !isReservedKey(e.nativeEvent)) {
          e.preventDefault();
          e.stopPropagation();
          driver.cancel();
        }
      }}
    >
      <div className="key-head">
        <h3>
          <output>
            {remap ? 'Change ' + name : driver.notice || 'Tap to change keys'}
          </output>
        </h3>
        {remap ? (
          <button type="button" onClick={driver.cancel}>
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => driver.commit(DEFAULT_KEYS, 'Default keys restored')}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Reset keys
          </button>
        )}
      </div>
      <Cards editor={editor} driver={driver} />
      {remap ? (
        <KeyDeck
          save={save}
          name={name}
          collision={driver.collision}
          error={driver.notice}
          bind={driver.bind}
        />
      ) : (
        <QuickSets driver={driver} save={save} />
      )}
    </div>
  );
}
