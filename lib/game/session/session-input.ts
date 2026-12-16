import type { GameSession } from './session-view';
import type { PointerKey } from './model';
import type { Action } from '../simulation';
import { STORAGE_KEY } from '../storage';

type Binding = 'primaryKey' | 'secondaryKey';
type Bindings = Pick<GameSession['save'], Binding>;
type Surface = 'field' | 'pad';
type MouseSession = Pick<GameSession, 'held' | 'pointerUp'> & {
  pointerDown(key: PointerKey, action: Action): void;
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
  action: (action: Action) => void;
  pause: (paused?: boolean) => void;
  save: Bindings;
  state: Pick<GameSession['state'], 'paused' | 'phase'>;
};

/** True for key codes the game can save, display and restore. */
export function isBindingCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z])$/.test(value)
  );
}

/** A reason to keep listening for a different key, or null for a usable code. */
export function bindingIssue(save: Bindings, binding: Binding, code: unknown) {
  if (!isBindingCode(code)) return 'unsupported';
  const other = binding === 'primaryKey' ? 'secondaryKey' : 'primaryKey';
  return save[other] === code ? 'duplicate' : null;
}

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

/** Pens, like fingers, use the two screen controls without mouse hints. */
export function pointerInput(type: string) {
  return type === 'mouse' ? 'mouse' : 'touch';
}

/** Left activates the chosen pad. Right always uses the secondary action. */
export function buttonAction(
  button: number,
  left: Action = 'primary',
): Action | null {
  if (button === 2) return 'secondary';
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
): Action | null {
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

/**
 * A mouse sends pointerdown only for the first button and pointerup only
 * for the last. Intermediate changes arrive as pointermove. Require a held
 * button from this surface so a drag or cancelled press cannot start play.
 */
export function mouseChord(
  c: MouseSession | null,
  surface: Surface,
  e: Pick<PointerEvent, 'button' | 'buttons' | 'pointerId' | 'pointerType'>,
) {
  if (!c || e.pointerType !== 'mouse') return;
  const action = buttonAction(e.button);
  if (!action) return;
  const primary: PointerKey = `${surface}-${e.pointerId}-primary`;
  const secondary: PointerKey = `${surface}-${e.pointerId}-secondary`;
  if (!c.held.has(primary) && !c.held.has(secondary)) return;
  const key = action === 'primary' ? primary : secondary;
  const mask = action === 'primary' ? 1 : 2;
  if (e.buttons & mask) c.pointerDown(key, action);
  else c.pointerUp(key);
}

/**
 * Releases the original press after a drag or lost capture. Both can fire
 * for one gesture, so a release only affects keys that are still held.
 */
export function releaseFieldPointer(
  c: Pick<GameSession, 'held' | 'pointerUp'> | null,
  pointerId: number,
  surface: Surface = 'field',
) {
  if (!c) return;
  for (const action of ['primary', 'secondary'] as const) {
    const key: PointerKey = `${surface}-${pointerId}-${action}`;
    if (c.held.has(key)) c.pointerUp(key);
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
  const up = (e: KeyboardEvent) => c.held.delete(e.code);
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
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  // A reload can hide the page before a blur. Stop queued sheet downloads
  // and keep any restored tab paused until the player chooses to resume.
  window.addEventListener('pagehide', blur);
  window.addEventListener('storage', storage);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    window.removeEventListener('pagehide', blur);
    window.removeEventListener('storage', storage);
    document.removeEventListener('visibilitychange', visibility);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
  };
}

// A button can own focus on its label or an icon nested inside it.
const KEYBOARD_OWNERS = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'summary',
  'dialog',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="dialog"]',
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
function commandFor(save: Bindings, code: string): Action | 'pause' | null {
  if (code === 'Escape') return 'pause';
  if (code === save.primaryKey) return 'primary';
  if (code === save.secondaryKey) return 'secondary';
  return code === 'KeyP' ? 'pause' : null;
}

/** A newly focused pause dialog accepts only a fresh, unassigned shortcut. */
export function pauseShortcut(save: Bindings, e: KeyInput & { key?: string }) {
  if (e.repeat || isReservedKey(e)) return false;
  return commandFor(save, e.key === 'Escape' ? 'Escape' : e.code) === 'pause';
}

function available(c: KeySession, command: Action | 'pause') {
  if (command === 'pause') return c.screen === 'game';
  if (c.state.paused || c.state.phase === 'replay') return false;
  return c.screen === 'game' || (c.screen === 'home' && command === 'primary');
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
  const command = commandFor(c.save, e.code);
  if (!command || !available(c, command)) return;
  e.preventDefault();
  if (e.repeat || c.held.has(e.code)) return;
  if (command === 'pause') {
    c.pause();
    return;
  }
  c.held.add(e.code);
  c.action(command);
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
    c.graphics?.restoreGraphics();
    c.graphicsLost = false;
    c.pictureTime = undefined;
    c.last = 0;
  } catch {
    c.error =
      'The picture could not recover. Reload to return to your saved event.';
  }
  c.publish();
}
