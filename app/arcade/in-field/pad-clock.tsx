import { useLayoutEffect, useRef } from 'react';
import { jumpTarget, type GameState } from '@/lib/game/simulation';
import type { ControllerRef } from '../../screens/types';
import { jumpEye, jumpRail } from './approach';
import { Dial, moveEye } from './dial';

/** Reflect the same takeoff window as the runway. Only v10 has auto-aim. */
export function padClock(game: GameState) {
  if (game.phase !== 'runup') return;
  const gate = jumpTarget(game);
  return gate.guided ? undefined : jumpRail(game.x, gate);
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
