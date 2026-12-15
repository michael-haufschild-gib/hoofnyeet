import { launchPercent } from '@/lib/game/catalogue/encores/runway';
import { brakeAt, RINGS } from '@/lib/game/catalogue/encores/banking';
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
import { controlPair, type PadState } from '../arcade/pads';
import { keyLabel } from './control-hint';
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
  state: PadState;
  ability: GameState['ability'];
}) {
  if (state.friend && state.icon !== 'special')
    return <FriendArt id={state.friend} />;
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
}: Omit<PadProps, 'ability'>) {
  const { label, detail, fill } = state;
  return (
    <>
      <span className="pad-label">
        <b>{label}</b>
        <small id={action + '-detail'}>{detail}</small>
      </span>
      {scale && <PadClock scale={scale} controller={controller} />}
      <span className="pad-inputs">
        <span>
          {state.icon === 'run' && 'Hold '}
          <kbd>{keyLabel(keyCap)}</kbd>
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

function Pad({ action, state, keyCap, scale, controller, ability }: PadProps) {
  const { label, hot, disabled } = state;
  const compact = label.length > 10;
  function release(e: PointerEvent<HTMLButtonElement>) {
    releaseFieldPointer(controller.current, e.pointerId, 'pad');
  }
  return (
    <button
      className={`action-pad ${action} ${hot ? 'hot' : ''} ${compact ? 'compact' : ''}`}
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
      <span className="pad-icon">
        <PadIcon state={state} ability={ability} />
      </span>
      <PadFace
        state={state}
        action={action}
        keyCap={keyCap}
        scale={scale}
        controller={controller}
      />
    </button>
  );
}

/** Labels, input hints and charge are always derived from the same sampled tick. */
export function ActionPads({
  game,
  save,
  assisted,
  controller,
}: {
  game: GameState;
  save: SaveData;
  assisted: boolean;
  controller: ControllerRef;
}) {
  const clock = padClock(game);
  const { primary, secondary } = controlPair(game, assisted, save.gentle);
  const wreck = game.wreck;
  if (
    wreck &&
    (game.contentVersion ?? 0) >= 9 &&
    wreck.time >= brakeAt(wreck.show?.bank)
  )
    return <Finish game={game} bounces={wreck.show?.bounces ?? 0} />;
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
        keyCap={save.primaryKey}
        controller={controller}
        ability={game.ability}
      />
      <Pad
        action="secondary"
        state={secondary}
        scale={clock}
        keyCap={save.secondaryKey}
        controller={controller}
        ability={game.ability}
      />
    </section>
  );
}

/** The real controls go away when the last paid burst has finished.
 * Keep the same safe area while the shoe delivers its verdict. */
function Finish({ game, bounces }: { game: GameState; bounces: number }) {
  return (
    <section className="play-controls" aria-label="Automatic finish">
      <output className="post-match last-bow">
        <span>Launch</span>
        <b>{launchPercent(game)}%</b>
        <i aria-hidden="true">★</i>
        <b>
          {bounces}/{RINGS.count}
        </b>
        <span>Bounces</span>
      </output>
    </section>
  );
}
