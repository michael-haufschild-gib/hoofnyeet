import { guideAir } from '../arcade/skill-progress';
import type { Derived } from './derive-view';
import { launchPercent } from '@/lib/game/catalogue/encores/runway';
import { RINGS } from '@/lib/game/catalogue/encores/banking';
import { padClock, PadClock } from '../arcade/in-field/pad-clock';
import { memo, useLayoutEffect, useRef, type PointerEvent } from 'react';
import {
  buttonAction,
  capturePress,
  pointerInput,
  pointerKey,
  mouseChord,
  releaseFieldPointer,
} from '@/lib/game/session/session-input';
import {
  ArrowBigUp,
  Feather,
  RotateCw,
  Megaphone,
  Zap,
  AudioWaveform,
  Star,
} from 'lucide-react';
import { relicArt } from '@/lib/game/content';
import type { Action, GameState } from '@/lib/game/simulation';
import type { SaveData } from '@/lib/game/storage';
import { Sticker, FriendArt } from '../arcade/sticker';
import {
  automaticFinish,
  controlPair,
  type PadMove,
  type PadState,
} from '../arcade/pads';
import {
  keyLabel,
  padSide,
  runwayKeys,
  type KeyPair,
} from '@/lib/game/session/bindings';
import type { ControllerRef } from './types';

const symbols = {
  run: Zap,
  jump: ArrowBigUp,
  flap: Feather,
  honk: Megaphone,
  roll: RotateCw,
  pulse: AudioWaveform,
  special: Star,
};

function PadIcon({
  state,
  ability,
}: {
  state: PadMove;
  ability: GameState['ability'];
}) {
  if (state.friend && state.icon !== 'special')
    return <FriendArt id={state.friend} />;
  if (
    state.icon === 'punch' ||
    state.icon === 'fart' ||
    state.icon === 'angel' ||
    state.icon === 'buck' ||
    state.icon === 'bite'
  )
    return <i className={'ring-prop ' + state.icon} aria-hidden="true" />;
  if (state.icon === 'bounce')
    return <img src={relicArt('pinball')} alt="" width={28} height={28} />;
  if (state.icon === 'boost')
    return <span className="pad-hog" aria-hidden="true" />;
  if (state.icon === 'kick') return <Sticker name="shoe" />;
  if (state.icon === 'special' && state.label !== 'CALL CREW')
    return <img src={relicArt(ability)} alt="" width={42} height={42} />;
  const Icon = symbols[state.icon];
  return <Icon strokeWidth={2.8} aria-hidden="true" />;
}

function pressPad(
  e: PointerEvent<HTMLButtonElement>,
  controller: ControllerRef,
  action: Action,
  runway: boolean,
) {
  const press = buttonAction(e.button, action, runway);
  if (!press) return;
  e.preventDefault();
  if (!capturePress(e.currentTarget, e.pointerId)) {
    controller.current?.action(press, false, pointerInput(e.pointerType));
    return;
  }
  controller.current?.pointerDown(
    pointerKey('pad', e, press),
    press,
    pointerInput(e.pointerType),
  );
}

/** Pass the sampled values directly so an unchanged pad can skip a render. */
interface PadProps extends PadState {
  group: GameState['phase'];
  action: Action;
  keyCap: string;
  scale?: ReturnType<typeof padClock>;
  controller: ControllerRef;
  ability: GameState['ability'];
}

function PadFace(state: PadProps) {
  const { action, keyCap, scale, controller, ability, label, detail, fill } =
    state;
  return (
    <>
      {!state.alternatives && (
        <span className="pad-icon">
          <PadIcon state={state} ability={ability} />
        </span>
      )}
      <span className="pad-label" data-moves={state.alternatives && 'two'}>
        {state.alternatives?.map((move) => (
          <b
            key={move.label}
            data-selected={move.label === label}
            aria-hidden={move.label !== label}
          >
            <span className="pad-icon">
              <PadIcon state={move} ability={ability} />
            </span>
            {move.label}
          </b>
        )) ?? <b>{label}</b>}
        <small id={action + '-detail'}>{detail}</small>
      </span>
      {scale && <PadClock scale={scale} controller={controller} />}
      <span className="pad-inputs">
        <span>
          {state.icon === 'run' && 'Hold '}
          <kbd>{keyCap}</kbd>
        </span>
        <small>
          or{' '}
          {padSide(action, state.group === 'runup') === 'primary'
            ? 'left click'
            : 'right click'}
        </small>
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

function releaseKeys(pressed: Set<string>, held: ReadonlySet<string>) {
  for (const id of pressed) if (!held.has(id)) pressed.delete(id);
}

// The browser's :active misses canvas touches and keyboard chords. Keep
// only contacts that started on this move. On takeoff, release the picture
// of RUN without releasing the player's key or pressing BITE for them.
function observeContact(
  c: ControllerRef['current'],
  button: HTMLButtonElement | null,
  action: Action,
  group: GameState['phase'],
) {
  if (!c || !button) return;
  // Only RUN may be held through the loading screen.
  const loading = group === 'runup' && action === 'primary';
  const pressed = new Set<string>(loading ? c.held : undefined);
  const update = (key?: string) => {
    if (key && !button.disabled) pressed.add(key);
    else releaseKeys(pressed, c.held);
    button.toggleAttribute('data-held', pressed.size > 0);
  };
  c.padContacts[action] = update;
  update();
  return () => {
    delete c.padContacts[action];
    button.removeAttribute('data-held');
  };
}

function controlGroup(game: GameState) {
  if (runwayKeys(game)) return 'runup';
  return game.phase === 'compression' ? 'approach' : game.phase;
}

// Each press still reads the live controller, including after a long hold.
const Pad = memo(function Pad(props: PadProps) {
  const { action, scale, controller, label, hot, disabled, group } = props;
  const runway = group === 'runup';
  const contact = useRef<HTMLButtonElement>(null);
  useLayoutEffect(
    () => observeContact(controller.current, contact.current, action, group),
    [controller, action, group],
  );
  const compact = label.length > 10;
  function release(e: PointerEvent<HTMLButtonElement>) {
    releaseFieldPointer(controller.current, e.pointerId, 'pad');
  }
  return (
    <button
      ref={contact}
      className={`action-pad ${action} ${hot ? 'hot' : ''} ${compact ? 'compact' : ''}`}
      data-field-control=""
      tabIndex={0}
      data-timed={scale && action}
      disabled={disabled}
      aria-label={label}
      aria-describedby={action + '-detail'}
      onPointerDown={(e) => pressPad(e, controller, action, runway)}
      onPointerMove={(e) => {
        mouseChord(controller.current, 'pad', e, runway);
      }}
      onPointerUp={release}
      onPointerCancel={() => controller.current?.cancelPointer()}
      onLostPointerCapture={release}
      onClick={(e) => {
        if (e.detail === 0) controller.current?.action(action);
      }}
      onContextMenu={(e) => e.preventDefault()}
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
  const left = padSide('primary', runway);
  const right = padSide('secondary', runway);
  return (
    <section className="play-controls" aria-label="Game controls">
      <Pad
        action={left}
        group={group}
        {...moves[left]}
        scale={clock}
        keyCap={keyLabel(save, 'primary', { pair })}
        controller={controller}
        ability={game.ability}
      />
      <Pad
        action={right}
        group={group}
        {...moves[right]}
        keyCap={keyLabel(save, 'secondary', { pair })}
        controller={controller}
        ability={game.ability}
      />
    </section>
  );
}

/** At the boot drop the real controls yield to the final score.
 * Keep the same safe area while the shoe delivers its verdict. */
function Finish({ game, bounces }: { game: GameState; bounces: number }) {
  const modern = (game.contentVersion ?? 0) >= 10;
  return (
    <section className="play-controls" aria-label="Automatic finish">
      <output className="post-match last-bow">
        <span>{modern ? 'Spins' : 'Launch'}</span>
        <b>{modern ? game.flips : launchPercent(game) + '%'}</b>
        <i aria-hidden="true">★</i>
        <b>
          {bounces}/{RINGS.count}
        </b>
        <span>Bounces</span>
      </output>
    </section>
  );
}
