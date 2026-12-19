import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  assignedAction,
  keyLabel,
  keyPair,
  type KeyPair,
} from '@/lib/game/session/bindings';
import { Rehearsal } from '@/lib/game/crew/chicken';
import {
  buttonAction,
  capturePress,
  isReservedKey,
  mouseChord,
  pointerKey,
  releaseFieldPointer,
} from '@/lib/game/session/session-input';
import type { Action } from '@/lib/game/game-state';
import type { SaveData } from '@/lib/game/storage';
import { Sticker, FriendArt } from '../arcade/sticker';
import { AfterJump, ControlHint, type GuideKit } from './control-hint';

const notes = {
  waiting: 'Try it on a chicken!',
  'run-first': 'Run first!',
  running: 'Run, chicken!',
  green: 'JUMP NOW!',
  early: 'Too early. Scrambled.',
  late: 'Too late. Fried.',
  jump: 'Mind the eggs…',
};

/** Practice and the real gate share labels, never held keys or actions. */
export interface GuideKeyboard {
  pair?: KeyPair;
  choose: (pair: KeyPair) => void;
}

type BirdPose = ReturnType<Rehearsal['pose']>;
type ActionPad = { action: Action; assisted: boolean };
type Press = (action: Action, binding?: string) => void;

function keyAction(
  e: KeyboardEvent<HTMLButtonElement>,
  save: SaveData,
  press: Press,
  keyboard: GuideKeyboard,
) {
  if (isReservedKey(e.nativeEvent)) return;
  const action = assignedAction(save, e.code, true);
  if (!action) return;
  e.preventDefault();
  if (e.repeat) return;
  const pair = keyPair(e.code);
  if (pair && pair !== keyboard.pair) keyboard.choose(pair);
  press(action, e.code);
}

/** Both keys and the two real mouse buttons work here before any drawing
 * surface exists. A keyboard click from assistive software has no pointer. */
function padEvents(action: Action, press: Press, bird: Rehearsal) {
  const buttons = {
    held: bird.held,
    pointerDown: (key: string, hit: Action) => press(hit, key),
    releaseControl: (key: string) => bird.held.delete(key),
  };
  const release = (e: PointerEvent<HTMLButtonElement>) =>
    releaseFieldPointer(buttons, e.pointerId, 'pad');
  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      const hit = buttonAction(e.button, action, true);
      if (!hit) return;
      e.preventDefault();
      press(
        hit,
        capturePress(e.currentTarget, e.pointerId)
          ? pointerKey('pad', e, hit)
          : undefined,
      );
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      mouseChord(buttons, 'pad', e, true);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
}

function trial(bird: Rehearsal, draw: (pose: BirdPose) => void) {
  let id = 0;
  let last = 0;
  function next(now: number) {
    id = 0;
    bird.advance(Math.max(0, (now - last) / 1000));
    last = now;
    draw(bird.pose());
    if (bird.active) id = requestAnimationFrame(next);
  }
  return {
    stop() {
      cancelAnimationFrame(id);
      id = 0;
      bird.held.clear();
    },
    play: (action: Action, key?: string) => {
      bird.press(action, key);
      draw(bird.pose());
      if (bird.active && !id) {
        last = performance.now();
        id = requestAnimationFrame(next);
      }
    },
  };
}

function useChicken(save: SaveData, assisted: boolean, contentVersion: number) {
  const [actor] = useState(() => new Rehearsal(save, assisted, contentVersion));
  const [pose, draw] = useState(() => actor.pose());
  const [show] = useState(() => trial(actor, draw));
  useEffect(() => {
    const blur = () => actor.held.clear();
    const lift = (e: globalThis.KeyboardEvent) => actor.held.delete(e.code);
    window.addEventListener('blur', blur);
    window.addEventListener('keyup', lift);
    return () => {
      show.stop();
      window.removeEventListener('blur', blur);
      window.removeEventListener('keyup', lift);
    };
  }, [show, actor]);
  return { actor, pose, press: show.play };
}

function practiceLabel(pad: ActionPad, version: number) {
  if (pad.action === 'secondary')
    return version >= 10 ? 'Jump any time' : 'Jump on green';
  if (version >= 10 && pad.assisted) return 'Tap or hold Run';
  return pad.assisted ? 'Hold to run' : 'Run up';
}

function PracticePad({
  pad,
  actor,
  press,
  keyboard,
  save,
}: {
  save: SaveData;
  pad: ActionPad;
  actor: Rehearsal;
  press: Press;
  keyboard: GuideKeyboard;
}) {
  const { action } = pad;
  const jump = action === 'secondary';
  return (
    <button
      type="button"
      className={'first-run-action' + (jump ? ' jump-lesson' : '')}
      aria-label={jump ? 'Practice jumping' : 'Practice running'}
      {...padEvents(action, press, actor)}
      onKeyDown={(e) => keyAction(e, save, press, keyboard)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!e.detail) press(action);
      }}
    >
      <Sticker name={jump ? 'rocket' : 'shoe'} />
      <b>{practiceLabel(pad, actor.contentVersion)}</b>
      <ControlHint
        action={action}
        pair={keyboard.pair}
        save={save}
        hold={!jump && pad.assisted}
      />
      {actor.contentVersion < 10 && (
        <span className="old-flight">
          <span className="guide-run-key">
            {keyLabel(save, action, { runway: true, pair: keyboard.pair })}{' '}
            ·{' '}
          </span>
          {!jump ? (
            <>
              <strong>Roll</strong> to recruit
            </>
          ) : (
            <>
              <strong>Flap</strong> for lift
            </>
          )}
        </span>
      )}
    </button>
  );
}

function verdict(pose: BirdPose) {
  if (pose.guided && pose.result === 'running') return 'Jump any time!';
  if (pose.result !== 'perfect' && pose.result !== 'safe')
    return notes[pose.result];
  if (pose.guided) return 'CLUCK ME! IT FLIES!';
  if (pose.result === 'perfect') return 'BULLSEYE! ' + pose.launch + '%';
  const nudge = pose.gold
    ? pose.early
      ? 'Jump later'
      : 'Jump earlier'
    : 'Run faster';
  return pose.launch + '% · ' + nudge;
}

function captionSide({ guided, result, x }: BirdPose) {
  if (!guided || result === 'waiting' || result === 'run-first') return;
  return x < 50 ? 'right' : 'left';
}

function JumpBand({ pose }: { pose: BirdPose }) {
  if (pose.guided) return null;
  const { start, end } = pose;
  const gate: CSSProperties & { '--run-in': string; '--span': string } = {
    '--run-in': start + '%',
    '--span': end - start + '%',
  };
  const mark: CSSProperties & { '--gold-x': string; '--gold-width': string } = {
    '--gold-x': (pose.gold?.left ?? 0) + '%',
    '--gold-width': (pose.gold?.width ?? 0) + '%',
  };
  return (
    <>
      <div className="hen-gate" style={gate} />
      {pose.gold && (
        <div aria-hidden="true" className="hen-gold" style={mark} />
      )}
    </>
  );
}

/** A miniature rehearsal is entirely optional. It retains the same chicken
 * as a cold course becomes playable and stops its clock at every outcome. */
export function ChickenRun({
  keyboard,
  save,
  assisted,
  contentVersion,
  kit,
}: {
  kit?: GuideKit;
  save: SaveData;
  keyboard: GuideKeyboard;
  assisted: boolean;
  contentVersion: number;
}) {
  const { actor, pose, press } = useChicken(save, assisted, contentVersion);
  // Rehearsal frames only move the bird. Keep bindings, hints and their
  // event handlers until the player changes a key or the lesson changes.
  const controls = useMemo(
    () => (
      <>
        <div className="first-run-actions">
          <PracticePad
            actor={actor}
            keyboard={keyboard}
            save={save}
            press={press}
            pad={{ assisted, action: 'secondary' }}
          />
          <PracticePad
            actor={actor}
            keyboard={keyboard}
            save={save}
            press={press}
            pad={{ assisted, action: 'primary' }}
          />
        </div>
        {pose.guided && (
          <AfterJump kit={kit} save={save} pair={keyboard.pair} />
        )}
      </>
    ),
    [actor, assisted, keyboard, kit, pose.guided, press, save],
  );
  const { x, y, result } = pose;
  const miss = result === 'early' || result === 'late';
  const reduced = save.reduced;
  const lift = pose.guided ? 0.27 : 0.345;
  const turn = reduced
    ? 0
    : result === 'perfect' || result === 'safe'
      ? Math.min(92, -y)
      : 0;
  const hen: CSSProperties & {
    '--run': string;
    '--hop': string;
    '--spin': string;
  } = {
    '--run': x + '%',
    '--hop': y * (reduced ? 0.14 : lift) + '%',
    '--spin': turn + 'deg',
  };
  return (
    <div className="rehearsal" data-step={result} data-guided={pose.guided}>
      <div className="hen-runway">
        <div className="hen-boot" />
        <JumpBand pose={pose} />
        <span className="hen" style={hen}>
          {miss ? <i className="fried-egg" /> : <FriendArt id="eggatha" />}
        </span>
        <output data-side={captionSide(pose)}>{verdict(pose)}</output>
      </div>
      {controls}
    </div>
  );
}
