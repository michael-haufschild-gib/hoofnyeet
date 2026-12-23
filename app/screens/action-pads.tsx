import { guideAir } from '../arcade/skill-progress';
import type { Derived } from './derive-view';
import { launchPercent } from '@/lib/game/catalogue/encores/runway';
import { RINGS } from '@/lib/game/catalogue/encores/banking';
import { padClock, PadClock } from '../arcade/in-field/pad-clock';
import { memo } from 'react';
import { Star } from 'lucide-react';
import { usePad } from '../arcade/in-field/pad-input';
import { SpecialPad } from '../arcade/in-field/special-pad';
import { specialPad } from '@/lib/game/special/pad';
import type { Action, GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import { automaticFinish, controlPair, type PadState } from '../arcade/pads';
import {
  keyLabel,
  outerPad,
  runwayKeys,
  type KeyPair,
} from '@/lib/game/session/bindings';
import type { ControllerRef } from './types';

/** Pass the sampled values directly so an unchanged pad can skip a render. */
interface PadProps extends PadState {
  group: GameState['phase'];
  action: Action;
  keyCap: string;
  scale?: ReturnType<typeof padClock>;
  controller: ControllerRef;
}

function PadFace(state: PadProps) {
  const { action, keyCap, scale, controller, label, detail, fill } = state;
  return (
    <>
      <span className="pad-label">
        <b>{label}</b>
        <small id={action + '-detail'} className="sr-only">
          {detail}
        </small>
      </span>
      {scale && <PadClock scale={scale} controller={controller} />}
      <span className="pad-inputs">
        <kbd>{keyCap}</kbd>
      </span>
      {!scale && fill !== undefined && (
        <progress
          className="pad-charge"
          value={fill}
          max={1}
          aria-hidden="true"
        />
      )}
    </>
  );
}

function controlGroup(game: GameState) {
  if (runwayKeys(game)) return 'runup';
  return game.phase === 'compression' ? 'approach' : game.phase;
}

// Each press still reads the live controller, including after a long hold.
const Pad = memo(function Pad(props: PadProps) {
  const { action, scale, controller, label, hot, disabled, group } = props;
  const compact = label.length > 7;
  const controls = usePad(controller, action, group);
  return (
    <button
      {...controls}
      className={`action-pad ${action} ${hot ? 'hot' : ''} ${compact ? 'compact' : ''}`}
      data-long={label.length > 10 || undefined}
      data-timed={scale && action}
      disabled={disabled}
      aria-label={label}
      aria-describedby={action + '-detail'}
    >
      <PadFace {...props} />
    </button>
  );
});

/** Labels, input hints and charge are always derived from the same sampled tick. */
export function ActionPads({
  game,
  goal,
  save,
  pair,
  assisted,
  controller,
}: {
  game: GameState;
  goal: Derived['goal'];
  save: SaveData;
  pair?: KeyPair;
  assisted: boolean;
  controller: ControllerRef;
}) {
  const group = controlGroup(game);
  const runway = group === 'runup';
  const clock = padClock(game);
  const moves = controlPair(game, assisted, save.gentle);
  const { primary, secondary } = moves;
  if (game.phase === 'flight') guideAir(game, goal, primary, secondary);
  if (automaticFinish(game))
    return <Finish game={game} bounces={game.wreck?.show?.bounces ?? 0} />;
  if (game.jumpMiss && game.wreck)
    return (
      <section className="play-controls" aria-label="False start">
        <output className="post-match">
          <span>{primary.label}</span>
          <b>{primary.detail}</b>
          <i aria-hidden="true">–</i>
          <b>{secondary.detail}</b>
          <span>{secondary.label}</span>
        </output>
      </section>
    );
  // Keep both DOM nodes in place. A held thumb keeps capture while only
  // the moves change from JUMP / RUN to BUCK / BITE and then to flight.
  const left = outerPad('primary', runway);
  const middle = specialPad(game);
  const right = outerPad('secondary', runway);
  return (
    <section
      className="play-controls"
      aria-label="Game controls"
      data-special={middle && true}
    >
      <Pad
        action={left}
        group={group}
        {...moves[left]}
        scale={clock}
        keyCap={keyLabel(save, 'primary', { pair })}
        controller={controller}
      />
      {middle && (
        <SpecialPad
          {...middle}
          disabled={game.paused || game.phase === 'countdown'}
          jumpNow={runway && secondary.hot}
          group={group}
          keyCap={keyLabel(save, 'special', { pair })}
          controller={controller}
        />
      )}
      <Pad
        action={right}
        group={group}
        {...moves[right]}
        keyCap={keyLabel(save, 'secondary', { pair })}
        controller={controller}
      />
    </section>
  );
}

/** Keep the controls' safe area. Reuse the dial's star to avoid a cold
 * system font lookup on the frame the boot drops. */
function Finish({ game, bounces }: { game: GameState; bounces: number }) {
  const modern = (game.contentVersion ?? 0) >= 10;
  return (
    <section className="play-controls" aria-label="Automatic finish">
      <output className="post-match last-bow">
        <span>{modern ? 'Spins' : 'Launch'}</span>
        <b>{modern ? game.flips : launchPercent(game) + '%'}</b>
        <Star aria-hidden="true" size="0.63em" fill="currentColor" />
        <b>
          {bounces}/{RINGS.count}
        </b>
        <span>Bounces</span>
      </output>
    </section>
  );
}
