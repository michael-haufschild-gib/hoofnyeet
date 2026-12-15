import { useLayoutEffect, useRef } from 'react';
import { jumpTarget, type GameState } from '@/lib/game/simulation';
import type { ControllerRef } from '../../screens/types';
import { jumpEye, jumpRail } from './approach';
import { Dial, moveEye } from './dial';

/** Only the trampoline jump uses an aiming rail. */
export function padClock(game: GameState) {
  return game.phase === 'runup'
    ? jumpRail(game.x, jumpTarget(game))
    : undefined;
}

function update(cursor: HTMLElement, game: GameState) {
  if (game.phase === 'runup')
    cursor.style.transform = moveEye(jumpEye(game.x, jumpTarget(game)));
}

function followCursor(
  session: ControllerRef['current'],
  cursor: HTMLElement | undefined | null,
) {
  const cast = session?.graphics?.cast;
  if (!session || !cast || !cursor) return;
  const follow = (game: GameState) => update(cursor, game);
  cast.gauge = follow;
  follow(session.state);
  return () => {
    if (cast.gauge === follow) cast.gauge = undefined;
  };
}

/** Only the cursor transform runs at frame rate. Mount one listener per
 * action window, with no geometry reads, timers or state updates. */
export function PadClock({
  scale,
  controller,
}: {
  scale: NonNullable<ReturnType<typeof padClock>>;
  controller: ControllerRef;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(
    () =>
      followCursor(
        controller.current,
        ref.current?.querySelector<HTMLElement>('.bank-cursor'),
      ),
    [controller],
  );
  return (
    <span className="pad-clock" ref={ref} aria-hidden="true">
      <Dial green={scale.green} gold={scale.gold} eye={scale.eye} />
    </span>
  );
}
