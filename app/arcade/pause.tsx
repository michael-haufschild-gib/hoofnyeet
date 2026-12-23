import { specialPad } from '@/lib/game/special/pad';
import { keyLabel, outerPad, runwayKeys } from '@/lib/game/session/bindings';
import { controlPair } from './pads';
import type { ViewState } from '@/lib/game/controller';
import { CONTENT_VERSION } from '@/lib/game/content';
import type { Derived } from '../screens/derive-view';
import { RunDetails } from '../screens/play-hud';
import { hasDeal, QuickLedger } from '../quick/gear';
import {
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ButtonHTMLAttributes,
} from 'react';
import { Home, Play, Settings2 } from 'lucide-react';

import { isReservedKey, pauseShortcut } from '@/lib/game/session/session-input';
import type { SaveData } from '@/lib/game/storage';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../panels/game-modal';

function releasedInside(e: PointerEvent<HTMLButtonElement>, id: number | null) {
  if (id !== e.pointerId) return false;
  return e.currentTarget.contains(
    document.elementFromPoint(e.clientX, e.clientY),
  );
}

/** A second thumb generates no click while the first holds RUN. Handle
 * its release once, ignoring compatibility clicks and drags off the button. */
export function usePauseButton(
  track: (e: PointerEvent<HTMLButtonElement>) => boolean,
  onRelease: () => void,
  activate = onRelease,
): ButtonHTMLAttributes<HTMLButtonElement> {
  const touch = useRef<number | null>(null);
  return {
    onPointerDown(e) {
      touch.current =
        e.pointerType === 'touch' && track(e) ? e.pointerId : null;
    },
    onPointerCancel(e) {
      if (touch.current === e.pointerId) touch.current = null;
    },
    onPointerUp(e) {
      if (releasedInside(e, touch.current)) onRelease();
    },
    onClick(e) {
      if (!e.detail || touch.current === null) activate();
    },
  };
}

function pauseKey(
  e: KeyboardEvent<HTMLDivElement>,
  save: SaveData,
  dismiss: () => void,
) {
  // Focus moves from Pause to Resume before a held Enter key repeats.
  if (e.repeat && (e.key === 'Enter' || e.code === 'Space')) {
    if (!isReservedKey(e.nativeEvent)) e.preventDefault();
    return;
  }
  if (e.code !== 'KeyP' || !pauseShortcut(save, e.nativeEvent)) return;
  e.preventDefault();
  dismiss();
}

function PauseOptions({
  run,
  onSettings,
  onHome,
}: {
  run: ViewState['run'];
  onSettings: () => void;
  onHome: () => void;
}) {
  const liveTour = run?.status === 'playing' && run.mode !== 'quick';
  return (
    <div className="pause-options">
      <button className="table-link" onClick={onSettings}>
        <Settings2 size={16} /> Settings
      </button>
      <button
        className="table-link"
        aria-describedby={liveTour ? 'tour-exit' : undefined}
        onClick={onHome}
      >
        <Home size={16} /> Home
      </button>
      {liveTour && (
        <DialogDescription id="tour-exit">
          Home scraps this attempt. Results save rewards.
        </DialogDescription>
      )}
    </div>
  );
}

function PauseLegend({ view }: { view: ViewState }) {
  const { game, save, keyPair: pair } = view;
  const middle = specialPad(game);
  if (!middle || view.playback) return null;
  const pads = controlPair(game, true, save.gentle);
  const runway = runwayKeys(game);
  return (
    <div className="pause-legend">
      <span>
        {pads[outerPad('primary', runway)].label}
        <kbd>{keyLabel(save, 'primary', { pair })}</kbd>
      </span>
      <span>
        {middle.label}
        <kbd>{keyLabel(save, 'special', { pair })}</kbd>
      </span>
      <span>
        {pads[outerPad('secondary', runway)].label}
        <kbd>{keyLabel(save, 'secondary', { pair })}</kbd>
      </span>
      <small>
        {runway
          ? 'Hold RUN. Tap JUMP or YEET on green. Aim for gold!'
          : 'Tap the middle for another trick. Either side steers it.'}
      </small>
    </div>
  );
}

/** Pause without losing the current jump, flight or rebound. */
export function PauseScreen({
  view,
  derived,
  onResume,
  onSettings,
  onHome,
}: {
  view: ViewState;
  derived: Derived;
  onResume: () => void;
  onSettings: () => void;
  onHome: () => void;
}) {
  const { game, save, run } = view;
  const resume = useRef<HTMLButtonElement>(null);
  const press = usePauseButton((e) => !e.isPrimary, onResume);
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open, details) => {
        if (
          details.reason === 'escape-key' &&
          !pauseShortcut(save, details.event)
        ) {
          details.cancel();
          return;
        }
        if (!open) onResume();
      }}
    >
      <DialogContent
        data-slot="pause-content"
        className={hasDeal(run) ? 'pause-card gear-card' : 'pause-card'}
        initialFocus={resume}
        finalFocus={false}
        showCloseButton={false}
        onKeyDown={(e) => pauseKey(e, save, onResume)}
      >
        <DialogTitle>
          Paused.
          {run && run.mode !== 'quick' && (
            <small className="event-chip">
              Event {run.stage + 1} / {derived.route?.events}
            </small>
          )}
        </DialogTitle>
        <button
          ref={resume}
          data-resume=""
          className="arcade-button"
          {...press}
        >
          RESUME <Play size={19} fill="currentColor" />
        </button>
        <PauseOptions run={run} onSettings={onSettings} onHome={onHome} />
        <div className="pause-info">
          <RunDetails
            game={game}
            run={run}
            goal={derived.goal}
            best={save.best}
            bestQuick={
              run?.contentVersion === CONTENT_VERSION
                ? save.bestQuick
                : undefined
            }
            stamps={save.stamps}
            contractClear={derived.contractClear}
          />
          <PauseLegend view={view} />
          <QuickLedger run={run} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
