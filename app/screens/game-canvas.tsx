import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import {
  isReservedKey,
  fieldAction,
  capturePress,
  pointerInput,
  pointerKey,
  mouseChord,
  releaseFieldPointer,
} from '@/lib/game/session/session-input';
import { padSide, runwayKeys } from '@/lib/game/session/bindings';
import { guestAction, rollingAction } from '@/lib/game/session/guest-action';
import {
  allowMiddleClick,
  blockScroll,
  cancelPress,
} from '../arcade/in-field/pad-input';
import type { ControllerRef } from './types';

function replayKey(
  e: KeyboardEvent<HTMLCanvasElement>,
  controller: ControllerRef,
) {
  const game = controller.current;
  if (!game?.playback || isReservedKey(e.nativeEvent)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) game.pause();
  } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    e.preventDefault();
    game.jumpToHighlight(e.code === 'ArrowLeft' ? -1 : 1);
  }
}

function tapTarget(
  game: NonNullable<ControllerRef['current']>,
  e: PointerEvent<HTMLCanvasElement>,
) {
  const { state, renderer } = game;
  if (state.phase === 'flight')
    return guestAction(
      e,
      e.currentTarget.getBoundingClientRect(),
      renderer,
      renderer.cast.parade,
    );
  if (
    state.phase === 'landing' &&
    state.wreck?.show?.rolling &&
    e.button === 0 &&
    (e.pointerType === 'touch' || e.pointerType === 'pen')
  )
    return rollingAction(
      e,
      e.currentTarget.getBoundingClientRect(),
      renderer,
      state.wreck,
    );
  return;
}

function pickAction(
  game: NonNullable<ControllerRef['current']>,
  e: PointerEvent<HTMLCanvasElement>,
) {
  if (e.pointerType !== 'mouse' && game.graphics?.ready) {
    const action = tapTarget(game, e);
    if (action) return action;
  }
  if (e.button === 1 && !allowMiddleClick(game)) return;
  const side = fieldAction(e, e.currentTarget, !!game.state.wreck?.show?.bank);
  return side && padSide(side, runwayKeys(game.state));
}

/**
 * The play field. Pointer capture is claimed on press so a drag off the canvas
 * still releases the control, and the context menu is suppressed because the
 * right button presses the right pad.
 */
export function GameCanvas({
  canvasRef,
  active,
  controller,
  onFocus,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  active: boolean;
  controller: ControllerRef;
  onFocus: () => void;
}) {
  function release(e: PointerEvent<HTMLCanvasElement>) {
    releaseFieldPointer(controller.current, e.pointerId);
  }
  return (
    <canvas
      ref={canvasRef}
      tabIndex={active ? 0 : -1}
      aria-label="Hoof and Yeet game field"
      onKeyDown={(e) => replayKey(e, controller)}
      onPointerDown={(e) => {
        const game = controller.current;
        if (
          !game ||
          game.screen !== 'game' ||
          game.state.paused ||
          game.state.phase === 'replay'
        )
          return;
        const action = pickAction(game, e);
        if (!action) return;
        e.preventDefault();
        onFocus();
        if (!capturePress(e.currentTarget, e.pointerId)) {
          game.action(action, false, pointerInput(e.pointerType));
          return;
        }
        game.pointerDown(
          pointerKey('field', e, action),
          action,
          pointerInput(e.pointerType),
        );
      }}
      onPointerMove={(e) => {
        const game = controller.current;
        if (game)
          mouseChord(
            game,
            'field',
            e,
            runwayKeys(game.state),
            allowMiddleClick(game),
          );
      }}
      onPointerUp={release}
      onPointerCancel={(e) =>
        cancelPress(controller.current, e.pointerId, 'field')
      }
      onAuxClick={(e) => blockScroll(e, controller)}
      onMouseDown={(e) => blockScroll(e, controller)}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
