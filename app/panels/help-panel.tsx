import { ControlHint, RunHint } from '../screens/control-hint';
import { FriendArt } from '../arcade/sticker';
import type { SaveData } from '@/lib/game/storage';

const GUIDE_ROWS = [
  ['On track', 'Run', 'Jump'],
  ['In air', 'Flap', 'Air trick'],
  ['On landing', 'Bounce', 'Power'],
] as const;

/** A reference for the current bindings, available before the first attempt. */
export function HelpPanel({ save }: { save: SaveData }) {
  return (
    <div className="lesson">
      <fieldset className="home-controls" aria-label="How to play">
        <div className="guide-row guide-inputs">
          <span aria-hidden="true" />
          <ControlHint action="primary" keyCode={save.primaryKey} />
          <ControlHint action="secondary" keyCode={save.secondaryKey} />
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
      </fieldset>
      <ol className="lesson-steps">
        <li>
          <FriendArt id="eggatha" />
          <span>
            <b>Go for distance</b>
            <RunHint code={save.primaryKey} assisted /> to build speed. Jump on
            green. Hit the gold star to keep more speed all the way to the shoe.
          </span>
        </li>
        <li>
          <FriendArt id="porkchop" />
          <span>
            <b>Recruit the crash crew</b>
            Use your air trick on green to catch a rider. Gold adds speed. Each
            rider adds 50% fuel to a bounce.
          </span>
        </li>
        <li>
          <FriendArt id="honcho" />
          <span>
            <b>Every BOUNCE lands perfectly.</b>
            Fire your power often for distance. Save up to six bounces for
            points and top speed. Hits six and ten spend your fuel
            automatically. Then comes the shoe.
          </span>
        </li>
      </ol>
    </div>
  );
}
