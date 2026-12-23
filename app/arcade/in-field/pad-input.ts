import {
  useLayoutEffect,
  useRef,
  type PointerEvent,
  type MouseEvent,
} from 'react';
import type { Control, GameState } from '@/lib/game/simulation';
import { stageFor } from '@/lib/game/special/pad';
import type { ControllerRef } from '../../screens/types';
import {
  buttonAction,
  capturePress,
  pointerInput,
  pointerKey,
  mouseChord,
  releaseFieldPointer,
} from '@/lib/game/session/session-input';

/** Only an active game using the third action claims the wheel button. */
export function allowMiddleClick(c: ControllerRef['current']) {
  return (
    c?.screen === 'game' && !c.state.paused && stageFor(c.state) !== undefined
  );
}

/** Prevent native autoscroll and auxiliary click dispatch on the play field. */
export function blockScroll(e: MouseEvent, controller: ControllerRef) {
  if (e.button === 1 && allowMiddleClick(controller.current))
    e.preventDefault();
}

/** A cancelled gesture ends its own contacts. Pause when the last one goes. */
export function cancelPress(
  c: ControllerRef['current'],
  pointerId: number,
  surface: 'pad' | 'field',
) {
  if (!c) return;
  releaseFieldPointer(c, pointerId, surface);
  if (!c.held.size) c.cancelPointer();
}

function pressPad(
  e: PointerEvent<HTMLButtonElement>,
  controller: ControllerRef,
  action: Control,
  runway: boolean,
) {
  const press = buttonAction(e.button, action, runway);
  if (!press || (press === 'special' && !allowMiddleClick(controller.current)))
    return;
  e.preventDefault();
  if (!capturePress(e.currentTarget, e.pointerId)) {
    controller.current?.action(press, false, pointerInput(e.pointerType));
    return;
  }
  controller.current?.pointerDown(
    pointerKey('pad', e, press),
    press,
    pointerInput(e.pointerType),
  );
}

function releaseKeys(pressed: Set<string>, held: ReadonlySet<string>) {
  for (const id of pressed) if (!held.has(id)) pressed.delete(id);
}

// The browser's :active misses canvas touches and keyboard chords. Keep
// only contacts that started on this move. On takeoff, release the picture
// of RUN without releasing the player's key or pressing BITE for them.
function observeContact(
  c: ControllerRef['current'],
  button: HTMLButtonElement | null,
  action: Control,
  group: GameState['phase'],
) {
  if (!c || !button) return;
  // Only RUN may be held through the loading screen.
  const loading = group === 'runup' && action === 'primary';
  const pressed = new Set<string>(loading ? c.held : undefined);
  const update = (key?: string) => {
    if (key && !button.disabled) pressed.add(key);
    else releaseKeys(pressed, c.held);
    button.toggleAttribute('data-held', pressed.size > 0);
  };
  c.padContacts[action] = update;
  update();
  return () => {
    delete c.padContacts[action];
    button.removeAttribute('data-held');
  };
}

/** Keep pointer ownership on the element that began this press, through every move change. */
export function usePad(
  controller: ControllerRef,
  action: Control,
  group: GameState['phase'],
) {
  const runway = group === 'runup';
  const contact = useRef<HTMLButtonElement>(null);
  useLayoutEffect(
    () => observeContact(controller.current, contact.current, action, group),
    [controller, action, group],
  );
  function release(e: PointerEvent<HTMLButtonElement>) {
    releaseFieldPointer(controller.current, e.pointerId, 'pad');
  }

  function wheel(e: MouseEvent<HTMLButtonElement>) {
    blockScroll(e, controller);
  }
  return {
    ref: contact,
    'data-field-control': '',
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) =>
      pressPad(e, controller, action, runway),
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) =>
      mouseChord(
        controller.current,
        'pad',
        e,
        runway,
        allowMiddleClick(controller.current),
      ),
    onPointerUp: release,
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) =>
      cancelPress(controller.current, e.pointerId, 'pad'),
    onLostPointerCapture: release,
    onMouseDown: wheel,
    onAuxClick: wheel,
    onClick(e: MouseEvent<HTMLButtonElement>) {
      if (e.detail === 0) controller.current?.action(action);
    },
    onContextMenu: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  };
}
