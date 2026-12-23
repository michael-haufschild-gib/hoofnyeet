import {
  assignedAction,
  bindingIssue,
  keyPair,
  padSide,
  runwayKeys,
  type Binding,
  type Bindings,
} from './bindings';
import type { GameSession } from './session-view';
import type { PointerKey } from './model';
import type { Control } from '../simulation';
import { STORAGE_KEY } from '../storage';
import { watchInputDevices } from './input/devices';

type Surface = 'field' | 'pad';
type MouseSession = Pick<GameSession, 'held' | 'releaseControl'> & {
  pointerDown(key: PointerKey, action: Control): void;
};
type KeyInput = Pick<
  KeyboardEvent,
  | 'code'
  | 'repeat'
  | 'defaultPrevented'
  | 'isComposing'
  | 'ctrlKey'
  | 'altKey'
  | 'metaKey'
  | 'shiftKey'
>;
type KeySession = Pick<GameSession, 'screen' | 'held'> & {
  preparation?: GameSession['preparation'];
  tutorial?: boolean;
  dismissTutorial?: () => void;
  keyPair?: GameSession['keyPair'];
  padContacts?: GameSession['padContacts'];
  action(action: Control): void;
  pause: (paused?: boolean) => void;
  save: Bindings;
  state: Pick<
    GameSession['state'],
    'paused' | 'phase' | 'launchSpan' | 'contentVersion'
  >;
};

/** Let the browser, IME and other handlers finish their own key sequences. */
export function isReservedKey(e: KeyInput) {
  return (
    e.defaultPrevented ||
    e.isComposing ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.shiftKey
  );
}

/**
 * Decides what the focused remap button should do. Only a pass allows native
 * handling. Tab moves focus and Escape cancels capture within the dialog.
 */
export function remapIntent(save: Bindings, binding: Binding, e: KeyInput) {
  if (isReservedKey(e) || e.code === 'Tab') return 'pass';
  if (e.repeat) return 'repeat';
  if (e.code === 'Escape') return 'cancel';
  return bindingIssue(save, binding, e.code) ?? 'bind';
}

/** Pens, like fingers, use the screen controls without mouse hints. */
export function pointerInput(type: string) {
  return type === 'mouse' ? 'mouse' : 'touch';
}

/** Left clicks follow the target. Right and middle stay physical. */
export function buttonAction(
  button: number,
  left: Control = 'primary',
  runway = false,
): Control | null {
  if (button === 1) return 'special';
  if (button === 2) return padSide('secondary', runway);
  return button === 0 ? left : null;
}

/**
 * Touch and pen use the press position in CSS pixels. Mouse buttons keep
 * their own actions across the entire field, independent of render scale.
 */
export function fieldAction(
  e: Pick<PointerEvent, 'button' | 'pointerType' | 'clientX'>,
  field: { getBoundingClientRect(): Pick<DOMRect, 'left' | 'width'> },
  primaryOnly = false,
): Control | null {
  // A moving player can cross the midline. Banking on touch requires the bank button.
  if (
    primaryOnly ||
    e.button !== 0 ||
    (e.pointerType !== 'touch' && e.pointerType !== 'pen')
  )
    return buttonAction(e.button);
  const { left, width } = field.getBoundingClientRect();
  return e.clientX >= left + width / 2 ? 'secondary' : 'primary';
}

/**
 * Capture can fail when focus moves and a browser cancels the pointer in
 * the same tick. Treat it as one tap so a lost release can never auto-run.
 */
export function capturePress(
  target: Partial<Pick<Element, 'setPointerCapture' | 'hasPointerCapture'>>,
  pointer: number,
) {
  if (!target.setPointerCapture) return false;
  try {
    target.setPointerCapture(pointer);
    // Capture can also be ignored silently if the button is no longer down.
    return target.hasPointerCapture?.(pointer) ?? true;
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === 'NotFoundError' || error.name === 'InvalidStateError')
    )
      return false;
    throw error;
  }
}

// A held Run can span the change to Bite. Keep the physical button
// alongside the original action so either one can be released first.
type Contact = Pick<PointerEvent, 'button' | 'pointerId'>;

/** Identify a captured press across the change of moves at takeoff. */
export function pointerKey(
  surface: Surface,
  e: Contact,
  action: Control,
): PointerKey {
  const origin = e.button === 1 ? 'middle-' : e.button === 2 ? 'right-' : '';
  return `${surface}-${e.pointerId}-${origin}${action}`;
}

function pressed(c: Pick<MouseSession, 'held'>, surface: Surface, e: Contact) {
  for (const action of ['primary', 'secondary', 'special'] as const) {
    const key = pointerKey(surface, e, action);
    if (c.held.has(key)) return key;
  }
  return;
}

// Whichever button started a gallop, the other can jump. This also
// covers a normal left click directly on the right-hand RUN button.
function chordAction(first: PointerKey, side: Control, runway: boolean) {
  if (!runway || side === 'special') return side;
  if (first.endsWith('-special')) return padSide(side, true);
  return first.endsWith('-primary') ? 'secondary' : 'primary';
}

const BUTTON_MASK = [1, 4, 2] as const;

function buttonHeld(e: Pick<PointerEvent, 'button' | 'buttons'>) {
  return (e.buttons & (BUTTON_MASK[e.button] ?? 0)) !== 0;
}

function chordOwner(
  c: MouseSession,
  surface: Surface,
  e: Contact & Pick<PointerEvent, 'buttons'>,
) {
  // Prefer an existing side over the middle. A normal left click can
  // also be holding RUN on the right-hand pad.
  for (const button of [0, 2, 1] as const) {
    if (button === e.button || !(e.buttons & BUTTON_MASK[button])) continue;
    const key = pressed(c, surface, { button, pointerId: e.pointerId });
    if (key) return key;
  }
  return;
}

/**
 * A mouse sends pointerdown only for the first button and pointerup only
 * for the last. Intermediate changes arrive as pointermove. Require a held
 * button from this surface so a drag or cancelled press cannot start play.
 */
export function mouseChord(
  c: MouseSession | null,
  surface: Surface,
  e: Pick<PointerEvent, 'button' | 'buttons' | 'pointerId' | 'pointerType'>,
  runway = false,
  withSpecial = true,
) {
  if (!c || e.pointerType !== 'mouse') return;
  const side = buttonAction(e.button);
  if (!side) return;
  const down = buttonHeld(e);
  const held = pressed(c, surface, e);
  if (held && !down) c.releaseControl(held);
  if (side === 'special' && !withSpecial) return;
  if (held || !down) return;
  const first = chordOwner(c, surface, e);
  if (!first) return;
  const action = chordAction(first, side, runway);
  c.pointerDown(pointerKey(surface, e, action), action);
}

/** Finish this pointer's buttons after a drag or lost capture, even across a jump. */
export function releaseFieldPointer(
  c: Pick<GameSession, 'held' | 'releaseControl'> | null,
  pointerId: number,
  surface: Surface = 'field',
) {
  if (!c) return;
  for (const button of [0, 2, 1]) {
    const key = pressed(c, surface, { button, pointerId });
    if (key) c.releaseControl(key);
  }
}

// A returning tab may have missed storage events while it was frozen. A null
// key also covers a real clear() notification for the entire origin.
function refreshTitle(c: GameSession, key: string | null = null) {
  if (c.screen === 'home' && (key === null || key === STORAGE_KEY))
    c.refreshProgress();
}

/** Attach browser listeners and retain their exact references for disposal. */
export function bindSession(
  c: GameSession & KeySession,
  canvas: HTMLCanvasElement,
) {
  const down = (e: KeyboardEvent) => handleKeyDown(c, e);
  const up = (e: KeyboardEvent) => c.releaseControl(e.code);
  // The shoe can replace a pad before its finger lifts. Capture may be
  // lost on the document or never start, so finish that pointer here.
  const releasePad = (e: PointerEvent) => {
    if (!c.held.size) return;
    releaseFieldPointer(c, e.pointerId, 'pad');
    releaseFieldPointer(c, e.pointerId);
  };
  const blur = () => {
    if (c.preparation) c.preparationInterrupted = true;
    c.clearInputs();
    if (c.screen === 'game') c.pause(true);
    else c.audio.pause();
  };
  const visibility = () => {
    if (document.hidden) blur();
    else refreshTitle(c);
  };
  const storage = (event: StorageEvent) => refreshTitle(c, event.key);
  const lost = (event: Event) => {
    event.preventDefault();
    c.graphicsLost = true;
    blur();
    c.clock.reset();
    c.publish();
  };
  // Pixi also handles this event. Wait for *all* listeners before invalidation.
  const restored = () => setTimeout(() => restorePicture(c), 0);
  const unwatch = watchInputDevices(() => c.clearInputs());
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('pointerup', releasePad);
  window.addEventListener('pointercancel', releasePad);
  window.addEventListener('blur', blur);
  // A reload can hide the page before a blur. Stop queued sheet downloads
  // and keep any restored tab paused until the player chooses to resume.
  window.addEventListener('pagehide', blur);
  window.addEventListener('storage', storage);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  return () => {
    unwatch();
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('pointerup', releasePad);
    window.removeEventListener('pointercancel', releasePad);
    window.removeEventListener('blur', blur);
    window.removeEventListener('pagehide', blur);
    window.removeEventListener('storage', storage);
    document.removeEventListener('visibilitychange', visibility);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
  };
}

// Run, Jump, Pause and the start card may keep field focus.
// Native buttons in a menu keep their own keyboard shortcuts.
const KEYBOARD_OWNERS = [
  'button:not([data-field-control])',
  'a',
  'input',
  'textarea',
  'select',
  'summary',
  'dialog:not([data-field-control])',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="dialog"]:not([data-field-control])',
  '[role="alertdialog"]',
  '[role="button"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="menu"]',
  '[role="tablist"]',
  '[role="switch"]',
  '[role="slider"]',
].join(',');

function ownsKeyboard(target: EventTarget | null) {
  return !!(
    target &&
    'closest' in target &&
    typeof target.closest === 'function' &&
    target.closest(KEYBOARD_OWNERS)
  );
}

/** Escape always pauses. P pauses only while it is free. */
function commandFor(
  save: Bindings,
  code: string,
  runway = false,
): Control | 'pause' | null {
  if (code === 'Escape') return 'pause';
  return (
    assignedAction(save, code, runway) ?? (code === 'KeyP' ? 'pause' : null)
  );
}

/** A newly focused pause dialog accepts only a fresh, unassigned shortcut. */
export function pauseShortcut(save: Bindings, e: KeyInput & { key?: string }) {
  if (e.repeat || isReservedKey(e)) return false;
  return commandFor(save, e.key === 'Escape' ? 'Escape' : e.code) === 'pause';
}

function available(c: KeySession, command: Control | 'pause') {
  const { preparation, screen, state } = c;
  if (command === 'special' && (state.contentVersion ?? 0) < 11) return false;
  if (preparation || c.tutorial)
    return command === 'primary' && !preparation?.failed;
  if (command === 'pause') return screen === 'game';
  const starts = screen === 'home' && command === 'primary';
  return (screen === 'game' || starts) && listening(state);
}

function listening({ paused, phase }: KeySession['state']) {
  return !paused && phase !== 'replay';
}

/** Pressing RUN is what the start card asks for. */
function acceptCard(c: KeySession) {
  if (c.tutorial || c.preparation?.guide === 'reading') c.dismissTutorial?.();
}

/** Notify the pad that owns this press once, even if the same key
 * stays down through the next change of controls. */
export function holdControl(
  c: Pick<KeySession, 'held' | 'padContacts'>,
  key: string,
  action: Control,
) {
  if (c.held.has(key)) return false;
  c.held.add(key);
  c.padContacts?.[action]?.(key);
  return true;
}

/**
 * Dispatches fresh presses with gameplay focus. A held key keeps browser
 * scrolling suppressed while the simulation repeats gallops on its own clock.
 */
export function handleKeyDown(
  c: KeySession,
  e: KeyInput & Pick<KeyboardEvent, 'target' | 'preventDefault'>,
) {
  if (isReservedKey(e) || ownsKeyboard(e.target)) return;
  const command = commandFor(
    c.save,
    e.code,
    !!c.preparation || runwayKeys(c.state),
  );
  if (!command || !available(c, command)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (command === 'pause') {
    c.pause();
    return;
  }
  acceptCard(c);
  if (!holdControl(c, e.code, command)) return;
  c.keyPair = keyPair(e.code) ?? c.keyPair;
  // A fresh hold belongs to the course being loaded. Keyup can still
  // release it before GO. Never replay a tap or jump from a loading screen.
  if (!c.preparation) c.action(command);
}

/**
 * Rebuilds the picture after the browser restores the WebGL context.
 *
 * A rebuild that throws leaves the session in an error state rather than a
 * blank canvas, because the saved event is still recoverable by reloading.
 */
export function restorePicture(c: GameSession) {
  if (c.disposed) return;
  try {
    const active = c.screen === 'game' || c.screen === 'results';
    c.graphics?.restoreGraphics(
      active ? (c.playback?.sample ?? c.state) : undefined,
    );
    c.graphicsLost = false;
    c.pictureTime = undefined;
    c.last = 0;
  } catch {
    c.error =
      'The picture could not recover. Reload to return to your saved event.';
  }
  c.publish();
}
