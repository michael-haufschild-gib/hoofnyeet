import { assignedAction, keyLabel } from '@/lib/game/session/bindings';
import { ControlHint, RunHint } from '../screens/control-hint';
import { FriendArt } from '../arcade/sticker';
import type { SaveData } from '@/lib/game/storage';

const GUIDE_ROWS = [
  ['Leap', 'Buck', 'Bite'],
  ['In air', 'Flap', 'Air trick'],
  ['On landing', 'Bounce', 'Power'],
] as const;

/** A reference for the current bindings, available before the first attempt. */
export function HelpPanel({ save }: { save: SaveData }) {
  return (
    <div className="dialog-body lesson" tabIndex={-1}>
      <fieldset className="home-controls" aria-label="How to play">
        <div className="guide-row guide-inputs">
          <span aria-hidden="true" />
          <ControlHint action="primary" save={save} runway />
          <ControlHint action="secondary" save={save} runway />
        </div>
        <div className="guide-row">
          <span className="guide-phase">On track</span>
          <span className="guide-action">
            <b>Run</b>
          </span>
          <span className="guide-action">
            <b>Jump</b>
          </span>
        </div>
        <div className="guide-row guide-after">
          <span>After jump</span>
          <kbd>{keyLabel(save, 'primary')}</kbd>
          <kbd>{keyLabel(save, 'secondary')}</kbd>
        </div>
        {GUIDE_ROWS.map(([phase, primary, secondary]) => (
          <div className="guide-row" key={phase}>
            <span className="guide-phase">{phase}</span>
            <span className="guide-action">
              <b>{primary}</b>
            </span>
            <span className="guide-action">
              <b>{secondary}</b>
            </span>
          </div>
        ))}
        <span className="guide-run-key guide-pause">
          Pause · Esc{!assignedAction(save, 'KeyP') && ' or P'}
        </span>
      </fieldset>
      <ol className="lesson-steps">
        <li>
          <FriendArt id="eggatha" />
          <span>
            <b>Go for distance</b>
            <RunHint save={save} assisted /> to build speed. Then jump whenever.
            On the way to the spring, BUCK for speed or BITE for lift.
          </span>
        </li>
        <li>
          <FriendArt id="porkchop" />
          <span>
            <b>Recruit the crash crew</b>
            Use an air trick to snag the next rider. They add 50% fuel to a
            bounce. A full spin counts even if you land arse first.
          </span>
        </li>
        <li>
          <FriendArt id="honcho" />
          <span>
            <b>Every BOUNCE lands perfectly.</b>
            Fire your power often for distance. Save up to six bounces for
            points and top speed. Hits six and ten spend your fuel
            automatically. In between, left punches your own jaw. Right farts
            out a tiny demon.
          </span>
        </li>
        <li>
          <FriendArt id="quack" />
          <span>
            <b>Bribe the geese for bonus style</b>
            Spin loves tricks and riders. Filth wants left taps in midair and
            farts on the ground. Wreck wants bounces, punches and both hands.
            Their marks can’t fail you.
          </span>
        </li>
      </ol>
    </div>
  );
}
