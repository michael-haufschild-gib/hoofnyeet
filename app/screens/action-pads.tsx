import { airLesson } from '../arcade/skill-progress';
import type { Derived } from './derive-view';
import { launchPercent } from '@/lib/game/catalogue/encores/runway';
import { RINGS } from '@/lib/game/catalogue/encores/banking';
import { padClock, PadClock } from '../arcade/in-field/pad-clock';
import type { PointerEvent } from 'react';
import {
  buttonAction,
  capturePress,
  pointerInput,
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
) {
  const press = buttonAction(e.button, action);
  if (!press) return;
  e.preventDefault();
  if (!capturePress(e.currentTarget, e.pointerId)) {
    controller.current?.action(press, false, pointerInput(e.pointerType));
    return;
  }
  controller.current?.pointerDown(
    `pad-${e.pointerId}-${press}`,
    press,
    pointerInput(e.pointerType),
  );
}

/** Pointer capture keeps a dragged thumb on the control where the tap started. */
interface PadProps {
  action: Action;
  state: PadState;
  keyCap: string;
  scale?: ReturnType<typeof padClock>;
  controller: ControllerRef;
  ability: GameState['ability'];
}

function PadFace({
  action,
  state,
  keyCap,
  scale,
  controller,
  ability,
}: PadProps) {
  const { label, detail, fill } = state;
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
        <small>or {action === 'primary' ? 'left click' : 'right click'}</small>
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

function Pad(props: PadProps) {
  const { action, state, scale, controller } = props;
  const { label, hot, disabled } = state;
  const compact = label.length > 10;
  function release(e: PointerEvent<HTMLButtonElement>) {
    releaseFieldPointer(controller.current, e.pointerId, 'pad');
  }
  return (
    <button
      className={`action-pad ${action} ${hot ? 'hot' : ''} ${compact ? 'compact' : ''}`}
      data-field-control=""
      tabIndex={0}
      data-timed={scale && action}
      disabled={disabled}
      aria-label={label}
      aria-describedby={action + '-detail'}
      onPointerDown={(e) => pressPad(e, controller, action)}
      onPointerMove={(e) => {
        if (action === 'primary') mouseChord(controller.current, 'pad', e);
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
}

const airGoals = { rider: 'Goal · Catch a rider', spin: 'Goal · Spin once' };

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
  const keys = { runway: runwayKeys(game), pair };
  const clock = padClock(game);
  const { primary, secondary } = controlPair(game, assisted, save.gentle);
  if (
    game.phase === 'flight' &&
    goal &&
    (game.contentVersion ?? 0) >= 10 &&
    !game.flipActive &&
    !secondary.disabled
  ) {
    const aim = airLesson(game, goal);
    if (aim) secondary.detail = airGoals[aim];
  }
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
  return (
    <section className="play-controls" aria-label="Game controls">
      <Pad
        action="primary"
        state={primary}
        keyCap={keyLabel(save, 'primary', keys)}
        controller={controller}
        ability={game.ability}
      />
      <Pad
        action="secondary"
        state={secondary}
        scale={clock}
        keyCap={keyLabel(save, 'secondary', keys)}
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
