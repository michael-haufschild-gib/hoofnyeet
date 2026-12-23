import { useRef, type KeyboardEvent } from 'react';
import { Play } from 'lucide-react';
import type { ViewState } from '@/lib/game/controller';
import {
  assignedAction,
  keyLabel,
  type KeyPair,
} from '@/lib/game/session/bindings';
import type { SaveData } from '@/lib/game/storage';
import { JumpFilm, RunFilm } from '../arcade/marquee/film';
import '../arcade/start-card.css';
import { Dialog, DialogContent, DialogTitle } from '../panels/game-modal';

type Step = 'primary' | 'secondary';

const CLICK = { primary: 'right-click', secondary: 'left-click' } as const;

function StepKeys({
  save,
  pair,
  action,
}: {
  save: SaveData;
  pair?: KeyPair;
  action: Step;
}) {
  return (
    <small className="start-keys">
      <kbd>{keyLabel(save, action, { runway: true, pair })}</kbd> or{' '}
      {CLICK[action]}
    </small>
  );
}

/** One row for each step: what she does, the button, and when. */
function StartSteps({
  save,
  pair,
  hold,
}: {
  save: SaveData;
  pair?: KeyPair;
  hold: boolean;
}) {
  return (
    <ol className="start-steps">
      <li data-step="run">
        <RunFilm />
        <b className="start-pad">RUN</b>
        <p>
          <strong>{hold ? 'Hold' : 'Mash'} the right button</strong> until the
          trampoline.
          <StepKeys save={save} pair={pair} action="primary" />
        </p>
      </li>
      <li data-step="jump">
        <JumpFilm />
        <b className="start-pad">JUMP</b>
        <p>
          <strong>Tap the left button</strong> when it turns green.
          <StepKeys save={save} pair={pair} action="secondary" />
        </p>
      </li>
    </ol>
  );
}

// The dialog would swallow an arrow key. Pressing RUN here is the lesson
// learned, so let the field have it and start the run.
function releaseRun(save: SaveData) {
  return (
    e: KeyboardEvent<HTMLElement> & { preventBaseUIHandler: () => void },
  ) => {
    if (assignedAction(save, e.code, true) === 'primary')
      e.preventBaseUIHandler();
  };
}

/** Shown before every fresh run: first RUN, then JUMP. */
export function StartCard({
  save,
  pair,
  hold,
  preparation,
  onStart,
  onBack,
}: {
  save: SaveData;
  pair?: KeyPair;
  /** Older shared courses want taps instead of a held button. */
  hold: boolean;
  preparation: ViewState['preparation'];
  onStart: () => void;
  onBack: () => void;
}) {
  const go = useRef<HTMLButtonElement>(null);
  const queued = preparation?.guide === 'queued';
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next) onBack();
      }}
    >
      <DialogContent
        className="start-card"
        data-field-control=""
        data-still={save.reduced || undefined}
        initialFocus={go}
        onKeyDown={releaseRun(save)}
        showCloseButton={false}
      >
        <DialogTitle>First run. Then jump.</DialogTitle>
        <StartSteps save={save} pair={pair} hold={hold} />
        <div className="start-foot">
          <button className="table-link" onClick={onBack}>
            Back
          </button>
          <button
            ref={go}
            className="arcade-button"
            data-field-control=""
            disabled={queued}
            onKeyDown={(e) => {
              // The key that opened this card may still be down.
              if (e.repeat) e.preventDefault();
            }}
            onClick={onStart}
          >
            {queued ? 'Hold your horse…' : 'LET’S GO'}
            {!queued && <Play aria-hidden="true" fill="currentColor" />}
          </button>
        </div>
        <progress
          aria-label="Course assets"
          max={1}
          value={preparation?.progress ?? 1}
          data-done={!preparation || undefined}
        />
      </DialogContent>
    </Dialog>
  );
}
