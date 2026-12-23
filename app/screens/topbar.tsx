import { useRef } from 'react';
import { House, Settings, Volume2, VolumeX } from 'lucide-react';
import { Sticker } from '../arcade/sticker';

/** A personal distance record, with the attempt archive one tap behind it. */
function RecordButton({ best, open }: { best: number; open: () => void }) {
  const distance = best > 0 ? best.toFixed(1) : '0';
  return (
    <button
      className="record-button"
      aria-label={`Scrapbook, best distance ${distance} metres`}
      onClick={open}
    >
      <Sticker name="trophy" />
      <span>
        <small>Best</small>
        {distance}
        <span> m</span>
      </span>
    </button>
  );
}

/** Until the browser has had its first tap the button shows silence, and
 * that same tap switches sound on. It must not mute what it just opened,
 * even when the band starts between the press and the click. */
function SoundButton({
  on,
  waiting,
  toggle,
}: {
  on: boolean;
  waiting: boolean;
  toggle: () => void;
}) {
  const opening = useRef(false);
  const press = () => {
    opening.current = waiting;
  };
  const audible = on && !waiting;
  const Icon = audible ? Volume2 : VolumeX;
  return (
    <button
      className="icon-button"
      aria-label={audible ? 'Mute sound' : 'Enable sound'}
      onPointerDown={press}
      onKeyDown={press}
      onClick={() => {
        if (!waiting && !opening.current) toggle();
        opening.current = false;
      }}
    >
      <Icon size={21} strokeWidth={2.8} />
    </button>
  );
}

/** The title has a help shortcut and record. Other menus get a home button. */
export function Topbar({
  home,
  best,
  soundOn,
  soundWaiting,
  onHome,
  onHelp,
  onRecord,
  onToggleSound,
  onSettings,
}: {
  home: boolean;
  best: number;
  soundOn: boolean;
  soundWaiting: boolean;
  onHome: () => void;
  onHelp: () => void;
  onRecord: () => void;
  onToggleSound: () => void;
  onSettings: () => void;
}) {
  return (
    <header className="topbar">
      {home ? (
        <RecordButton best={best} open={onRecord} />
      ) : (
        <button
          className="brand"
          onClick={onHome}
          aria-label="Hoof and Yeet home"
        >
          <House aria-hidden="true" /> Home
        </button>
      )}
      <div className="header-actions">
        <SoundButton
          on={soundOn}
          waiting={soundWaiting}
          toggle={onToggleSound}
        />
        {home && (
          <button
            className="icon-button help-button"
            aria-label="How to play"
            onClick={onHelp}
          >
            ?
          </button>
        )}
        <button
          className="icon-button"
          aria-label="Settings and hats"
          onClick={onSettings}
        >
          <Settings size={21} strokeWidth={2.8} />
        </button>
      </div>
    </header>
  );
}
