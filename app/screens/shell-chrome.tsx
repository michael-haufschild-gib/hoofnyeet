import { Play } from 'lucide-react';
import { ChickenRun } from './rehearsal';
import type { ViewState } from '@/lib/game/controller';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { RunHint } from './control-hint';
import type { GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import type { Derived } from './derive-view';

/** The first-run guide, shown once until the player dismisses it. */
export function TutorialDialog({
  open,
  save,
  assisted,
  onDismiss,
  onBack,
  preparation,
  legacy = false,
}: {
  open: boolean;
  legacy?: boolean;
  save: SaveData;
  assisted: boolean;
  onDismiss: () => void;
  onBack: () => void;
  preparation: ViewState['preparation'];
}) {
  const close = preparation ? onBack : onDismiss;
  const queued = preparation?.guide === 'queued';
  const waiting = queued ? 'Starting soon' : 'Play when ready';
  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="first-run-guide" showCloseButton={false}>
        <DialogTitle>How to play</DialogTitle>
        <DialogDescription>
          <RunHint code={save.primaryKey} assisted={assisted} /> to build speed.
          Jump on green. Gold flies farthest.
        </DialogDescription>
        <ChickenRun save={save} assisted={assisted} />
        <p className="lesson-after">
          {legacy
            ? 'On landing, kick three times. Then bounce on green!'
            : 'Bounce to charge your power. Fire it to go farther!'}
        </p>
        <div className="lesson-foot">
          <button className="table-link lesson-back" onClick={onBack}>
            Back
          </button>
          <button
            className="arcade-button"
            disabled={queued}
            onClick={onDismiss}
          >
            {preparation ? waiting : 'LET’S GO'}
            {!queued && (
              <Play aria-hidden="true" fill="currentColor" size={18} />
            )}
          </button>
        </div>
        {preparation && (
          <div className="loading-track">
            <span>Preparing course</span>
            <progress
              aria-label="Course assets"
              max={1}
              value={preparation.progress}
            />
            <strong>{Math.round(preparation.progress * 100)}%</strong>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The single sentence a screen reader is given when the moment changes. */
function announcement(game: GameState, derived: Derived) {
  if (derived.results) {
    return `Attempt complete. ${game.distance.toFixed(1)} metres. ${game.havoc} havoc.`;
  }
  if (game.paused || derived.replay) return '';
  if (game.phase === 'runup' && derived.jump.ready) return 'Jump now';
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
