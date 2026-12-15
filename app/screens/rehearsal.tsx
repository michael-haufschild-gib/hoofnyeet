import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Rehearsal } from '@/lib/game/crew/chicken';
import {
  buttonAction,
  capturePress,
  isReservedKey,
  mouseChord,
} from '@/lib/game/session/session-input';
import type { Action } from '@/lib/game/game-state';
import type { SaveData } from '@/lib/game/storage';
import { Sticker, FriendArt } from '../arcade/sticker';
import { ControlHint } from './control-hint';

const notes = {
  waiting: 'Try it on a chicken!',
  running: 'Run, chicken!',
  green: 'JUMP NOW!',
  early: 'Too early. Scrambled.',
  late: 'Too late. Fried.',
  jump: 'Mind the eggs…',
};

type ActionPad = { keyCode: string; action: Action; assisted: boolean };
type Press = (action: Action, binding?: string) => void;

function keyAction(
  e: KeyboardEvent<HTMLButtonElement>,
  save: SaveData,
  press: Press,
) {
  if (isReservedKey(e.nativeEvent)) return;
  if (e.code !== save.primaryKey && e.code !== save.secondaryKey) return;
  e.preventDefault();
  if (!e.repeat)
    press(e.code === save.primaryKey ? 'primary' : 'secondary', e.code);
}

/** Both keys and the two real mouse buttons work here before any drawing
 * surface exists. A keyboard click from assistive software has no pointer. */
function padEvents(action: Action, press: Press, bird: Rehearsal) {
  const release = (e: PointerEvent<HTMLButtonElement>) =>
    bird.held.delete('pad-' + e.pointerId + '-primary');
  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      const hit = buttonAction(e.button, action);
      if (!hit) return;
      e.preventDefault();
      press(
        hit,
        capturePress(e.currentTarget, e.pointerId)
          ? 'pad-' + e.pointerId + '-' + hit
          : undefined,
      );
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      if (action !== 'primary' || e.button !== 2) return;
      mouseChord(
        {
          held: bird.held,
          pointerDown: (_key, hit) => press(hit),
          pointerUp: (key) => bird.held.delete(key),
        },
        'pad',
        e,
      );
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
}

function trial(
  bird: Rehearsal,
  draw: (pose: ReturnType<Rehearsal['pose']>) => void,
) {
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

function useChicken(save: SaveData, assisted: boolean) {
  const [actor] = useState(() => new Rehearsal(save.primaryKey, assisted));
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

function PracticePad({
  pad,
  actor,
  press,
  save,
}: {
  save: SaveData;
  pad: ActionPad;
  actor: Rehearsal;
  press: Press;
}) {
  const { action, assisted, keyCode } = pad;
  const jump = action === 'secondary';
  return (
    <button
      type="button"
      className={'first-run-action' + (jump ? ' jump-lesson' : '')}
      aria-label={jump ? 'Practice jumping' : 'Practice running'}
      {...padEvents(action, press, actor)}
      onKeyDown={(e) => keyAction(e, save, press)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!e.detail) press(action);
      }}
    >
      <Sticker name={jump ? 'rocket' : 'shoe'} />
      <b>{jump ? 'Jump on green' : assisted ? 'Hold to run' : 'Run up'}</b>
      <ControlHint action={action} keyCode={keyCode} />
      <span>
        {jump ? (
          <>
            <strong>Roll</strong> to recruit
          </>
        ) : (
          <>
            <strong>Flap</strong> for lift
          </>
        )}
      </span>
    </button>
  );
}

function verdict(pose: ReturnType<Rehearsal['pose']>) {
  if (pose.result === 'perfect') return 'BULLSEYE! ' + pose.launch + '%';
  if (pose.result !== 'safe') return notes[pose.result];
  const nudge = pose.gold
    ? pose.early
      ? 'Jump later'
      : 'Jump earlier'
    : 'Run faster';
  return pose.launch + '% · ' + nudge;
}

/** A miniature rehearsal is entirely optional. It retains the same chicken
 * as a cold course becomes playable and stops its clock at every outcome. */
export function ChickenRun({
  save,
  assisted,
}: {
  save: SaveData;
  assisted: boolean;
}) {
  const { actor, pose, press } = useChicken(save, assisted);
  const { start, end, x, y, result } = pose;
  const miss = result === 'early' || result === 'late';
  const reduced = save.reduced;
  const turn = reduced
    ? 0
    : result === 'perfect' || result === 'safe'
      ? Math.min(92, -y)
      : 0;
  const gate: CSSProperties & { '--run-in': string; '--span': string } = {
    '--run-in': start + '%',
    '--span': end - start + '%',
  };
  const mark: CSSProperties & { '--gold-x': string; '--gold-width': string } = {
    '--gold-x': (pose.gold?.left ?? 0) + '%',
    '--gold-width': (pose.gold?.width ?? 0) + '%',
  };
  const hen: CSSProperties & {
    '--run': string;
    '--hop': string;
    '--spin': string;
  } = {
    '--run': x + '%',
    '--hop': y * (reduced ? 0.14 : 0.345) + '%',
    '--spin': turn + 'deg',
  };
  return (
    <div className="rehearsal" data-step={result}>
      <div className="hen-runway">
        <div className="hen-gate" style={gate} />
        <div className="hen-boot" />
        {pose.gold && (
          <div aria-hidden="true" className="hen-gold" style={mark} />
        )}
        <span className="hen" style={hen}>
          {miss ? <i className="fried-egg" /> : <FriendArt id="eggatha" />}
        </span>
        <output>{verdict(pose)}</output>
      </div>
      <div className="first-run-actions">
        <PracticePad
          actor={actor}
          save={save}
          press={press}
          pad={{ keyCode: save.primaryKey, assisted, action: 'primary' }}
        />
        <PracticePad
          actor={actor}
          save={save}
          press={press}
          pad={{ keyCode: save.secondaryKey, assisted, action: 'secondary' }}
        />
      </div>
    </div>
  );
}
