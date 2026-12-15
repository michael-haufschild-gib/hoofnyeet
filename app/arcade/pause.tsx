import { hasDeal, QuickLedger } from '../quick/gear';
import type { RunState } from '@/lib/game/run';
import { useRef, type KeyboardEvent } from 'react';
import { Home, Play, Settings2 } from 'lucide-react';

import { isReservedKey, pauseShortcut } from '@/lib/game/session/session-input';
import type { SaveData } from '@/lib/game/storage';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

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

/** Pause without losing the current jump, flight or rebound. */
export function PauseScreen({
  save,
  run,
  onResume,
  onSettings,
  onHome,
}: {
  save: SaveData;
  run: RunState | null;
  onResume: () => void;
  onSettings: () => void;
  onHome: () => void;
}) {
  const resume = useRef<HTMLButtonElement>(null);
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
        <DialogTitle>Paused.</DialogTitle>
        <button ref={resume} className="arcade-button" onClick={onResume}>
          RESUME <Play size={19} fill="currentColor" />
        </button>
        <div className="pause-options">
          <button className="table-link" onClick={onSettings}>
            <Settings2 size={16} /> Settings
          </button>
          <button className="table-link" onClick={onHome}>
            <Home size={16} /> Home
          </button>
        </div>
        <QuickLedger run={run} />
      </DialogContent>
    </Dialog>
  );
}
