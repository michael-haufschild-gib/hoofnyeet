import type { BodyPose } from '../../crash';
import { type CarnageCue, noise } from '../../catalogue/escalation';
import { bossPose } from '../../catalogue/machinery';

/**
 * Seconds a boss set stays on stage after its cue fires. `bossShow` returns
 * null beyond it for recordings made before the quick cutaway.
 */
export const BOSS_SHOW_LIFE = 6;
/**
 * Seconds into a set before the machine reverses; the swap then eases in over
 * the following 0.65 s.
 */
export const BOSS_REVERSE = 2.4;

/** New defeat receipts play one setup, reversal and pose before retiring. */
export const BOSS_CHEER_LIFE = 1.06;
const turn = 0.12;
const reveal = 0.3;
const pose = 0.55;

// Cut the dead space between the original poses. Let the last expression
// breathe at normal speed, avoiding a fast loop of the incidental motion.
function cheerAge(t: number) {
  if (t < turn) return 1.04 + t;
  if (t < reveal) return BOSS_REVERSE + ((t - turn) * 0.65) / (reveal - turn);
  if (t < pose) return 3.8 + ((t - reveal) * 0.65) / (pose - reveal);
  return 4.45 + t - pose;
}

// A thrown object keeps the point where the actual moving boss let go.
// Anything already flying in the first pose starts at the recorded hit.
function releaseDelay(beat: number) {
  return Math.max(0, turn + ((beat - BOSS_REVERSE) * (reveal - turn)) / 0.65);
}
/**
 * Where each world's boss holds its victim, as fractions of the body box
 * (0..1 from its top-left corner) rather than pixels, so re-cutting the
 * artwork does not move the grip.
 */
export const BOSS_SOCKETS = {
  farm: { x: 0.27, y: 0.62 },
  candy: { x: 0.5, y: 0.56 },
  carnival: { x: 0.55, y: 0.46 },
  office: { x: 0.78, y: 0.32 },
  moon: { x: 0.5, y: 0.84 },
  afterlife: { x: 0.28, y: 0.58 },
  reef: { x: 0.235, y: 0.302 },
  feast: { x: 0.278, y: 0.348 },
  jurassic: { x: 0.286, y: 0.444 },
  opera: { x: 0.596, y: 0.271 },
  gut: { x: 0.582, y: 0.545 },
  clock: { x: 0.593, y: 0.419 },
  glue: { x: 0.734, y: 0.709 },
  chapel: { x: 0.297, y: 0.463 },
  vault: { x: 0.369, y: 0.51 },
  radio: { x: 0.273, y: 0.779 },
  hatchery: { x: 0.441, y: 0.344 },
  uranus: { x: 0.201, y: 0.163 },
  morgue: { x: 0.25, y: 0.674 },
  flume: { x: 0.445, y: 0.265 },
  aviary: { x: 0.196, y: 0.512 },
  crypt: { x: 0.345, y: 0.448 },
  noon: { x: 0.208, y: 0.424 },
  nebula: { x: 0.529, y: 0.225 },
} as const;
/**
 * Smoothstep of `n` clamped to 0..1 — the one curve every boss beat eases on,
 * so timings written as `(age - start) / span` all share a shape.
 */
export const bossEase = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

/**
 * The world point at fraction `u`,`v` of `body`'s box (0..1 from its top-left
 * corner), rotated by the body's angle. Pins a prop to a boss that is tumbling.
 */
export function bossSocket(
  body: Pick<BodyPose, 'x' | 'y' | 'w' | 'h' | 'angle'>,
  u: number,
  v: number,
) {
  const dx = (u - 0.5) * body.w,
    dy = (v - 0.5) * body.h;
  return {
    x: body.x + Math.cos(body.angle) * dx - Math.sin(body.angle) * dy,
    y: body.y + Math.sin(body.angle) * dx + Math.cos(body.angle) * dy,
  };
}

/** Release location follows the existing kinematic boss path, offset to the
 * actual recorded contact. It never advances or touches the crash world. */
export function bossEmission(cue: CarnageCue, body: BodyPose, delay: number) {
  const initial = bossPose(cue.world, cue.at, body);
  const wait = cue.cutaway ? releaseDelay(delay) : delay;
  const release = bossPose(cue.world, cue.at + wait, body);
  const socket = BOSS_SOCKETS[cue.world];
  return bossSocket(
    {
      ...body,
      x: cue.x + release.x - initial.x,
      y: cue.y + release.y - initial.y,
    },
    socket.x,
    socket.y,
  );
}

/**
 * Age in seconds of the `index`-th member of a group spawned every `interval`
 * seconds, or null before that member exists. Derived from absolute time
 * alone, so scrubbing a replay backwards removes exactly the same members.
 */
export function bossBirth(time: number, index: number, interval: number) {
  const age = time - index * interval;
  return age >= 0 ? age : null;
}

/**
 * The boss set's state at `time`, or null when the cue is not a boss beat, has
 * not started, has finished, or has no body to hang off.
 * `age` is the playhead in the original choreography. A marked defeat
 * cuts to the reversal and payoff early. `socket` is the world grip point.
 * `reverse`,
 * `punch` and `alpha` are 0..1 beat weights, and `variation` is -1 or 1 drawn
 * from the cue seed. Sampled from absolute time, so frame rate cannot alter it.
 */
export function bossShow(
  cue: CarnageCue,
  time: number,
  body: BodyPose | undefined,
) {
  const elapsed = time - cue.at;
  const life = cue.cutaway ? BOSS_CHEER_LIFE : BOSS_SHOW_LIFE;
  if (cue.kind !== 'boss' || elapsed < 0 || elapsed >= life || !body)
    return null;
  const age = cue.cutaway ? cheerAge(elapsed) : elapsed;
  const socket = BOSS_SOCKETS[cue.world];
  return {
    age,
    socket: bossSocket(body, socket.x, socket.y),
    reverse: bossEase((age - BOSS_REVERSE) / 0.65),
    punch: bossEase((age - 3.8) / 0.65),
    alpha: cue.cutaway
      ? 1 - bossEase((elapsed - 0.86) / 0.2)
      : 1 - bossEase((age - 5.6) / 0.4),
    variation: noise(cue.seed, 977) < 0.5 ? -1 : 1,
  };
}
