import { useLayoutEffect, useRef } from 'react';
import type { ArcadeShot } from '@/lib/game/crew/sightlines';
import { runwayKeys, type KeyPair } from '@/lib/game/session/bindings';
import type { PlayInput } from '@/lib/game/session/model';
import type { GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import type { Derived } from '../../screens/derive-view';
import type { ControllerRef } from '../../screens/types';
import { promptWord, readyAction } from './prompt';
import { promptDock } from './dock';

function inFlight(s: GameState) {
  return s.phase === 'flight' && (s.contentVersion ?? 0) >= 11;
}

function lettering(row: HTMLDivElement) {
  let font = 0;
  return (shot: ArcadeShot, s: GameState) => {
    shot.live = true;
    if (row.hidden) return;
    const { x, y, size } = promptDock(shot, s.phase === 'runup', inFlight(s));
    if (!font) row.style.removeProperty('visibility');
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
  // Replacing the menu can precede the first measured gallop by one paint.
  else row.style.visibility = 'hidden';
  return () => {
    if (cast.follow === place) cast.follow = undefined;
  };
}

/** A single pointer-transparent word pair. Field clicks keep their normal
 * left/right meanings even when the pointer is directly on the word. */
export function FieldSignals({
  game,
  goal,
  save,
  controller,
  source,
  pair,
}: {
  game: GameState;
  goal: Derived['goal'];
  save: SaveData;
  controller: ControllerRef;
  source?: PlayInput;
  pair?: KeyPair;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Touch keeps the renderer connected but never displays a key prompt.
  const action = source === 'touch' ? undefined : readyAction(game, goal);
  const word = promptWord(action, save, source, {
    runway: runwayKeys(game),
    pair,
  });
  // Pixi can already have painted the next phase while React still had
  // the cue hidden. Dock the returning word before the browser paints.
  useLayoutEffect(
    () => followPrompt(controller.current, ref.current),
    [controller, word],
  );
  return (
    <div
      className="field-prompt"
      hidden={!word}
      ref={ref}
      data-action={action}
      data-source={source}
      aria-hidden="true"
    >
      <span key={action}>{word}</span>
    </div>
  );
}
