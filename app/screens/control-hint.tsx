import { keyLabel, padSide, type Bindings } from '@/lib/game/session/bindings';
import type { Control } from '@/lib/game/simulation';
import '../arcade/in-field/action-ink.css';

const marks = { primary: 'jump', special: 'special', secondary: 'run' };

/** Use the physical side, since the two outer actions swap on the runway. */
export function ControlArt({ side }: { side: Control }) {
  return (
    <i className="action-ink" data-mark={marks[side]} aria-hidden="true" />
  );
}

/** Explain the keyboard shortcut without giving touch-only players a key prompt. */
export function RunHint({ save }: { save: Bindings }) {
  return (
    <>
      <span className="guide-run-key">
        Hold {keyLabel(save, 'primary', { runway: true })} or{' '}
      </span>
      <span className="guide-run-tap">hold Run</span>
    </>
  );
}

const clicks = { primary: 'left', special: 'middle', secondary: 'right' };

/** The keyboard, mouse and touch bindings for one action in the field guide. */
export function ControlHint({
  action,
  save,
}: {
  action: Control;
  save: Bindings;
}) {
  const side = padSide(action, true);
  return (
    <span className="guide-input">
      <span className="guide-keyboard">
        <kbd className={`guide-key ${action}`}>
          <ControlArt side={side} />
          {keyLabel(save, action, { runway: true })}
        </kbd>
        <span className="guide-mouse">or {clicks[side]} click</span>
      </span>
      <span className="guide-touch">
        <span className={`guide-key ${action}`} aria-hidden="true">
          <ControlArt side={side} />
        </span>
        <b>Tap {clicks[side]}</b>
      </span>
    </span>
  );
}
