import type { ComponentProps } from 'react';
import { Play } from 'lucide-react';
import { ChickenRun, type GuideKeyboard } from './rehearsal';
import type { ViewState } from '@/lib/game/controller';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { CourseProgress } from './overlays';
import { RunHint, type GuideKit } from './control-hint';
import type { GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import { assignedAction } from '@/lib/game/session/bindings';
import type { Derived } from './derive-view';

// WebKit can leave focus on the dialog, which normally traps every arrow.
// Let the field handle its Run binding while the confirmed course loads.
function queuedRun(
  save: SaveData,
  queued: boolean,
): ComponentProps<typeof DialogContent>['onKeyDown'] {
  if (!queued) return;
  return (e) => {
    if (assignedAction(save, e.code, true) === 'primary')
      e.preventBaseUIHandler();
  };
}

/** The first-run guide, shown once until the player dismisses it. */
export function TutorialDialog({
  open,
  save,
  assisted,
  onDismiss,
  onBack,
  preparation,
  contentVersion,
  kit,
  keyboard,
}: {
  open: boolean;
  contentVersion: number;
  kit?: GuideKit;
  keyboard: GuideKeyboard;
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
      <DialogContent
        className="first-run-guide"
        data-field-control={preparation?.guide}
        onKeyDown={queuedRun(save, queued)}
        showCloseButton={false}
      >
        <DialogTitle>How to play</DialogTitle>
        <DialogDescription>
          <RunHint save={save} assisted={assisted} pair={keyboard.pair} /> to
          build speed.{' '}
          {contentVersion >= 10
            ? 'Then JUMP whenever you feel like it.'
            : 'Jump on green. Gold flies farthest.'}
        </DialogDescription>
        <ChickenRun
          save={save}
          assisted={assisted}
          contentVersion={contentVersion}
          kit={kit}
          keyboard={keyboard}
        />
        {contentVersion < 10 && (
          <p className="lesson-after">
            {contentVersion < 8
              ? 'Use up your kicks. Then tap BOUNCE.'
              : 'Bounce to charge your power. Fire it to go farther!'}
          </p>
        )}
        <div className="lesson-foot">
          <button className="table-link lesson-back" onClick={onBack}>
            Back
          </button>
          <button
            className="arcade-button"
            data-field-control={preparation?.guide}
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
          <CourseProgress progress={preparation.progress} guide />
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
  if (game.phase === 'runup' && game.firstRun) return 'Run when ready';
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
