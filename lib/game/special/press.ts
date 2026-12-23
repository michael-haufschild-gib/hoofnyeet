import { voice } from './bank';
import { PHYSICS, type GameState, type Action } from '../game-state';
import { fresh, nextMove, remember } from './moves';
import type { Stage, Performance, TrickState } from './receipt';
import { stageFor } from './pad';

/** Collect once per tick so that the ordinary controls can finish first,
 * no matter which pointer the browser happens to deliver first. */
export function requestSpecial(s: GameState) {
  const stage = stageFor(s);
  if (!stage || s.phase === 'countdown' || s.paused) return;
  const trick = fresh(s, stage);
  if (trick.pending) return;
  // Answer a fresh press during the approach without launching twice,
  // replaying the entire sound or resetting the camera push.
  s.special =
    trick.armedAt === undefined
      ? { ...trick, pending: true }
      : { ...trick, flickAt: s.time };
}

function direction(s: GameState, m: TrickState): Action | undefined {
  if (m.stage !== 'spring') return m.last;
  const v = s.vault;
  if (!v || v.buckAt === v.biteAt) return;
  return v.buckAt > v.biteAt ? 'primary' : 'secondary';
}

const aim = {
  spring: [14, 7],
  air: [14, PHYSICS.flapLift / 4],
  ground: [1.2, 1.8],
} as const;

function stance(stage: Stage, move: number, side?: Action) {
  const [horizontal, vertical] = aim[stage];
  if (side) {
    const forward = stage === 'spring' ? 'primary' : 'secondary';
    return side === forward
      ? { dx: horizontal, dy: 0 }
      : { dx: 0, dy: -vertical };
  }
  // Inflatable lungs and a pair of fists lift the horse. The skewer
  // and the demon tyre fling it forward. Exploding doors kick it down.
  if ([55, 58].includes(move)) return { dx: 0, dy: -vertical };
  if ([56, 59].includes(move)) return { dx: horizontal, dy: 0 };
  if ([57, 60].includes(move)) return { dx: horizontal / 2, dy: vertical / 3 };
  return { dx: horizontal / 2, dy: -vertical / 2 };
}

function call(s: GameState, trick: TrickState, body?: number): Performance {
  const { stage, cue: previous } = trick;
  const use = trick.use + 1;
  const side = direction(s, trick);
  const move = nextMove(s, trick);
  const motion = stance(stage, move, side);
  // A change of trick redirects the same momentum. Even a button press
  // on every simulation tick cannot create thrust or cancel gravity.
  if (previous?.stage === stage && previous.body === body) {
    const prior = stance(stage, previous.move, previous.side);
    motion.dx -= prior.dx;
    motion.dy -= prior.dy;
  }
  const quick = previous && s.time - previous.at < 0.48;
  const seed = (s.seed ^ Math.imul(use, 0x9e3779b1) ^ (move << 16)) >>> 0;
  const cue = {
    stage,
    move,
    side,
    seed,
    at: s.time,
    armedAt:
      stage === 'ground' ? undefined : (trick.armedAt ?? trick.cue?.armedAt),
    body,
    quick,
    ...motion,
  };
  s.special = { stage, use, seen: remember(trick.seen, move), cue };
  s.events.push({
    kind: 'crew',
    value: quick ? 0.72 : 0.94,
    x: s.x,
    y: s.y - 42,
    sound: voice(move),
    foley: true,
  });
  return cue;
}

/** A press always plays, independently of either outside control. */
export function perform(s: GameState, stage: 'ground' | 'air', body?: number) {
  const trick = s.special;
  if (trick?.pending && trick.stage === stage) return call(s, trick, body);
  return;
}

function fly(s: GameState, cue?: Performance) {
  if (!cue) return;
  s.vx += cue.dx;
  s.vy += cue.dy;
}

/** A committed jump may already be in progress. In that case just arm it,
 * including the final tick of compression, without changing the approach. */
export function beforeMotion(
  s: GameState,
  jump: (state: GameState, key: 'secondary') => void,
) {
  const trick = s.special;
  if (!trick?.pending) return;
  if (s.phase === 'flight') return fly(s, perform(s, 'air'));
  if (trick.stage !== 'spring') return;
  if (s.phase === 'runup') jump(s, 'secondary');
  s.special = { ...trick, armedAt: s.time, pending: false };
}

/** Fire only when the trampoline actually releases its passenger. */
export function fireSpring(s: GameState) {
  const m = s.special;
  if (m?.armedAt !== undefined) fly(s, call(s, m));
}
