import { MOVES } from '@/lib/game/equipment/second';
import { relicById } from '@/lib/game/content';
import type { RunState } from '@/lib/game/run';
import {
  keyLabel,
  padSide,
  type Bindings,
  type KeyPair,
} from '@/lib/game/session/bindings';
import { ArrowUp, Zap } from 'lucide-react';
import type { Action } from '@/lib/game/simulation';

/** Explain the keyboard shortcut without giving touch-only players a key prompt. */
export function RunHint({
  save,
  pair,
  assisted,
}: {
  save: Bindings;
  pair?: KeyPair;
  assisted: boolean;
}) {
  return (
    <>
      <span className="guide-run-key">
        Hold {keyLabel(save, 'primary', { runway: true, pair })} or{' '}
      </span>
      <span className="guide-run-tap">{assisted ? 'hold' : 'tap'} Run</span>
    </>
  );
}

/**
 * The keyboard, mouse and touch bindings for one action, shown on the title
 * screen and in the first-run guide.
 */
export function ControlHint({
  action,
  save,
  pair,
  hold = false,
}: {
  action: Action;
  hold?: boolean;
  save: Bindings;
  pair?: KeyPair;
}) {
  const primary = action === 'primary';
  const left = padSide(action, true) === 'primary';
  return (
    <span className="guide-input">
      <span className="guide-keyboard">
        <kbd className={`guide-key ${action}`}>
          {keyLabel(save, action, { runway: true, pair })}
        </kbd>
        <span className="guide-mouse">
          or {left ? 'left click' : 'right click'}
        </span>
      </span>
      <span className="guide-touch">
        <span className={`guide-key ${action}`} aria-hidden="true">
          {primary ? <Zap size={18} /> : <ArrowUp size={18} />}
        </span>
        <b>{left ? 'Tap left' : hold ? 'Hold right' : 'Tap right'}</b>
      </span>
    </span>
  );
}

/** Only the equipped moves matter while the rest of the course is still loading. */
export type GuideKit = Pick<RunState, 'ability' | 'passives'>;

/** Show the moves that take over each side after the jump. */
export function AfterJump({
  kit,
  save,
  pair,
}: {
  kit?: GuideKit;
  save: Bindings;
  pair?: KeyPair;
}) {
  const id = kit && relicById(kit.ability)?.ability;
  const move = id ? MOVES[id] : undefined;
  return (
    <table className="pad-map" aria-label="Moves after jumping">
      <colgroup>
        <col />
        <col className="pad-phase" />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Left</span>
            <kbd className="guide-run-key">
              {keyLabel(save, 'primary', { pair })}
            </kbd>
          </th>
          <th scope="col">
            <span className="sr-only">Phase</span>
            <span className="guide-run-key">Then</span>
          </th>
          <th scope="col">
            <span className="sr-only">Right</span>
            <kbd className="guide-run-key">
              {keyLabel(save, 'secondary', { pair })}
            </kbd>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <b>BUCK</b> for speed
          </td>
          <th scope="row">Leap</th>
          <td>
            <b>BITE</b> for lift
          </td>
        </tr>
        <tr>
          <td>
            <b>
              {kit?.passives.includes('beans') ? 'FART BOOST' : 'FLAP'} · SPIT ·
              HONK
            </b>
          </td>
          <th scope="row">Air</th>
          <td>
            <b>{move?.air ?? 'Trick'}</b> for riders
          </td>
        </tr>
        <tr>
          <td>
            <b>BOUNCE</b> to charge
          </td>
          <th scope="row">Dirt</th>
          <td>
            <b>{move?.ground ?? 'Power'}</b> for speed
          </td>
        </tr>
      </tbody>
    </table>
  );
}
