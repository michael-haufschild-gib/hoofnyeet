import { useLayoutEffect, useRef } from 'react';
import type { ArcadeShot } from '@/lib/game/crew/sightlines';
import type { PlayInput } from '@/lib/game/session/model';
import type { GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import type { ControllerRef } from '../../screens/types';
import { promptWord, readyAction } from './prompt';
import { promptDock } from './dock';

function lettering(row: HTMLDivElement) {
  let font = 0;
  return (shot: ArcadeShot, s: GameState) => {
    shot.live = true;
    if (row.hidden) return;
    const { x, y, size } = promptDock(shot, s.phase === 'runup');
    if (font !== size) {
      row.style.fontSize = size + 'px';
      font = size;
    }
    row.style.transform =
      'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    if (s.phase === 'landing' || s.phase === 'flight') {
      const width = size * 2.8;
      shot.wager = {
        left: x - width,
        right: x + width,
        top: y - size * 0.67,
        bottom: y + size * 0.67,
      };
    }
  };
}

function followPrompt(
  session: ControllerRef['current'],
  row: HTMLDivElement | null,
) {
  const cast = session?.graphics?.cast;
  if (!session || !cast || !row) return;
  const place = lettering(row);
  cast.follow = place;
  if (cast.lastShot) place(cast.lastShot, session.state);
  return () => {
    if (cast.follow === place) cast.follow = undefined;
  };
}

/** A single pointer-transparent word pair. Field clicks keep their normal
 * left/right meanings even when the pointer is directly on the word. */
export function FieldSignals({
  game,
  save,
  controller,
  source,
}: {
  game: GameState;
  save: SaveData;
  controller: ControllerRef;
  source?: PlayInput;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const action = readyAction(game);
  const word = promptWord(action, save, source);
  useLayoutEffect(
    () => followPrompt(controller.current, ref.current),
    [controller],
  );
  return (
    <div
      className="field-prompt"
      hidden={!word}
      ref={ref}
      data-action={action}
      aria-hidden="true"
    >
      <span key={action}>{word}</span>
    </div>
  );
}
