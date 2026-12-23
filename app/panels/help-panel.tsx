import type { KeyboardEvent } from 'react';
import { assignedAction, keyLabel } from '@/lib/game/session/bindings';
import { isReservedKey } from '@/lib/game/session/session-input';
import { ControlArt, ControlHint, RunHint } from '../screens/control-hint';
import { FriendArt } from '../arcade/sticker';
import type { SaveData } from '@/lib/game/storage';

const GUIDE_ROWS = [
  ['Leap', 'Buck', 'Yeet', 'Bite'],
  ['In air', 'Flap', 'Stunt', 'Air trick'],
  ['Tumble', 'Bounce', 'Splat', 'Fart'],
] as const;

function PlayMap({ save }: { save: SaveData }) {
  return (
    <fieldset className="home-controls" aria-label="How to play">
      <div className="guide-row guide-inputs">
        <span aria-hidden="true" />
        <ControlHint action="secondary" save={save} />
        <ControlHint action="special" save={save} />
        <ControlHint action="primary" save={save} />
      </div>
      <Phase row={['On track', 'Jump', 'Yeet', 'Run']} />
      <div className="guide-row guide-after">
        <span>After jump</span>
        <kbd>{keyLabel(save, 'primary')}</kbd>
        <kbd>{keyLabel(save, 'special')}</kbd>
        <kbd>{keyLabel(save, 'secondary')}</kbd>
      </div>
      {GUIDE_ROWS.map((row) => (
        <Phase row={row} key={row[0]} />
      ))}
      <span className="guide-run-key guide-pause">
        Pause · Esc{!assignedAction(save, 'KeyP') && ' or P'}
      </span>
    </fieldset>
  );
}

function Phase({ row }: { row: readonly [string, string, string, string] }) {
  const [phase, left, middle, right] = row;
  return (
    <div className="guide-row">
      <span className="guide-phase">{phase}</span>
      <span className="guide-action">
        <b>{left}</b>
      </span>
      <span className="guide-action centre">
        <b>{middle}</b>
      </span>
      <span className="guide-action">
        <b>{right}</b>
      </span>
    </div>
  );
}

// Reversing native keyboard scrolling during its last frame can drop Home.
// Target this panel explicitly, leaving timing and reduced motion to CSS.
function scrollGuide(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Home' && event.key !== 'End') return;
  const body = event.currentTarget;
  if (event.target !== body || isReservedKey(event.nativeEvent)) return;
  event.preventDefault();
  body.scrollTo({ top: event.key === 'Home' ? 0 : body.scrollHeight });
}

/** A reference for the current bindings, available before the first attempt. */
export function HelpPanel({ save }: { save: SaveData }) {
  return (
    <section
      aria-label="Controls and scoring"
      className="dialog-body lesson"
      tabIndex={-1}
      onKeyDownCapture={scrollGuide}
    >
      <PlayMap save={save} />
      <ol className="lesson-steps">
        <li>
          <FriendArt id="eggatha" />
          <span>
            <b>Go for distance</b>
            <RunHint save={save} />. Tap JUMP or YEET on green. Gold sends you
            farthest. Before the spring, BUCK for speed or BITE for lift.
          </span>
        </li>
        <li>
          <ControlArt side="special" />
          <span>
            <b>Cause a scene</b>
            YEET jumps with a trick. STUNT in flight. After impact, SPLAT to
            roll as she rises or dive as she falls.
          </span>
        </li>
        <li>
          <FriendArt id="porkchop" />
          <span>
            <b>Recruit the crash crew</b>
            Grab a rider with an air trick for 50% more bounce fuel. Spins count
            arse first.
          </span>
        </li>
        <li>
          <FriendArt id="honcho" />
          <span>
            <b>She bounces on her own.</b>
            Left lifts her. Right farts her forward. BOUNCE fuels your power.
            Tap right to fire. Hits six and ten fire for you.
          </span>
        </li>
        <li>
          <FriendArt id="quack" />
          <span>
            <b>Bribe the geese for bonus style</b>
            Spin loves tricks and riders. Filth wants left taps in flight and
            farts on the rebound. Wreck loves BOUNCE, PUNCH and swapping sides.
          </span>
        </li>
      </ol>
    </section>
  );
}
