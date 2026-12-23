import type { GameState } from '@/lib/game/simulation';
import type { Derived } from './derive-view';

function runwayCue({ game, jump }: Derived) {
  if (game.firstRun) return 'Run when ready';
  if (!jump.ready) return '';
  return (game.contentVersion ?? 0) >= 11
    ? 'Jump now or press Yeet'
    : 'Jump now';
}

/** The single sentence a screen reader is given when the moment changes. */
function announcement(game: GameState, derived: Derived) {
  if (derived.results) {
    return `Attempt complete. ${game.distance.toFixed(1)} metres. ${game.havoc} havoc.`;
  }
  if (game.paused || derived.replay) return '';
  if (game.phase === 'runup') return runwayCue(derived);
  return game.phase === 'countdown' ? 'Get ready' : '';
}

/** The polite live region that narrates the run for assistive technology. */
export function LiveAnnouncer({ derived }: { derived: Derived }) {
  return (
    <span className="sr-only" aria-live="polite">
      {announcement(derived.game, derived)}
    </span>
  );
}
