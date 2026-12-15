import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import {
  isReservedKey,
  fieldAction,
  capturePress,
  pointerInput,
  mouseChord,
  releaseFieldPointer,
} from '@/lib/game/session/session-input';
import { guestAction } from '@/lib/game/session/guest-action';
import { Pause, Play } from 'lucide-react';
import type { ControllerRef } from './types';
import type { Derived } from './derive-view';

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

function pickAction(
  game: NonNullable<ControllerRef['current']>,
  e: PointerEvent<HTMLCanvasElement>,
) {
  if (
    game.state.phase === 'flight' &&
    e.pointerType !== 'mouse' &&
    game.graphics?.ready
  ) {
    const guest = guestAction(
      e,
      e.currentTarget.getBoundingClientRect(),
      game.renderer,
      game.renderer.cast.parade,
    );
    if (guest) return guest;
  }
  return fieldAction(e, e.currentTarget, !!game.state.wreck?.show?.bank);
}

/**
 * The play field. Pointer capture is claimed on press so a drag off the canvas
 * still releases the control, and the context menu is suppressed because the
 * right button is the secondary action.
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
          `field-${e.pointerId}-${action}`,
          action,
          pointerInput(e.pointerType),
        );
      }}
      onPointerMove={(e) => mouseChord(controller.current, 'field', e)}
      onPointerUp={release}
      onPointerCancel={() => controller.current?.cancelPointer()}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

/** The event counter and pause control that sit over the top of the field. */
export function ArenaTop({
  derived,
  onPause,
}: {
  derived: Derived;
  onPause: () => void;
}) {
  const { game, run, route, playing } = derived;
  return (
    <div className="arena-top">
      {playing && run?.mode !== 'quick' && (
        <span className="event-chip">
          {(run?.stage ?? 0) + 1} / {route?.events}
        </span>
      )}
      {playing && !derived.replay && (
        <button
          className="arena-pause"
          onClick={onPause}
          aria-label={game.paused ? 'Resume game' : 'Pause game'}
        >
          {game.paused ? <Play size={18} /> : <Pause size={18} />}
        </button>
      )}
    </div>
  );
}
