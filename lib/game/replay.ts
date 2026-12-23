import { STOMP_WINDUP } from './catalogue/crash-show';
import type { GameEvent, GameState } from './game-state';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

type Wreck = NonNullable<GameState['wreck']>;
type WreckBody = Wreck['bodies'][number];
const CUT_DISTANCE = 120;

/** Seconds of living event effects to restore after a cut, on the scene clock. */
export const REPLAY_TRAIL = 2;

/**
 * First sample strictly after a recording time. All actions sharing a tick
 * have happened by then, including inputs captured between simulation steps.
 */
export function indexAfterTime(
  samples: readonly { time: number }[],
  at: number,
): number {
  let low = 0,
    high = samples.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const sample = samples[mid];
    if (sample && sample.time <= at) low = mid + 1;
    else high = mid;
  }
  return low;
}

// The last stride before contact belongs to the moving pony. Keep the
// flight pose, timing cues and score until the precise landing beat.
function handoff(a: GameState, b: GameState) {
  if (!a.reactive || (a.contentVersion ?? 0) < 11 || b.failed) return;
  const span = (b.sceneTime ?? b.time) - (a.sceneTime ?? a.time);
  if (span <= 0 || span > 0.05) return;
  const phaseTime = a.phaseTime + span;
  if (a.phase === 'flight' && b.phase === 'landing' && b.wreck?.show?.rolling)
    return { ...b, x: b.wreck.focusX, rotation: b.impactRotation, phaseTime };
  if (nextPhase[a.phase] === b.phase)
    return { ...b, phaseTime, vx: a.vx, vy: a.vy };
  return;
}

const nextPhase: Partial<Record<GameState['phase'], GameState['phase']>> = {
  runup: 'approach',
  approach: 'compression',
  compression: 'flight',
};

/** A course or round boundary is a cut. Exact samples retain identity. */
function framePair(frames: readonly GameState[], at: number) {
  const first = frames[0];
  if (!first) throw new Error('No recorded frames');
  const index = indexAfterTime(frames, at);
  const a = frames[index - 1] ?? first;
  const b = frames[index];
  if (!b || !(at > a.time) || a.world !== b.world || a.round !== b.round)
    return { a, b: undefined, t: 0 };
  const target = a.phase === b.phase ? b : handoff(a, b);
  return { a, b: target, t: (at - a.time) / (b.time - a.time) };
}

/**
 * Map a wall-clock stamp to simulation time without constructing a wreck.
 * Legacy effects older than the retained footage still have a real age.
 */
function sceneAt(frames: readonly GameState[], at: number) {
  const { a, b, t } = framePair(frames, at);
  const scene = a.sceneTime ?? a.time;
  if (b) return mix(scene, Math.max(scene, b.sceneTime ?? b.time), t);
  const end = frames[frames.length - 1];
  if (at < a.time || a === end) return scene + (at - a.time);
  return scene;
}

/** A live reskin keeps travelling on the same rigid body. Older films
 * hold the costume until its recorded cue. A portal is a cut in both. */
function interpolateBody(
  body: WreckBody,
  to: WreckBody | undefined,
  t: number,
  focused: boolean,
  rolling: boolean,
  live?: WreckBody,
): WreckBody {
  if (!to || (!rolling && to.part !== body.part)) return body;
  // A still camera subject can still be gaining velocity. Reuse only
  // scenery where identity does not signal a cut to the camera.
  if (!focused && body.x === to.x && body.y === to.y && body.angle === to.angle)
    return body;
  if (Math.hypot(to.x - body.x, to.y - body.y) > CUT_DISTANCE) return body;
  const pose = live ? Object.assign(live, body) : { ...body };
  pose.x = mix(body.x, to.x, t);
  pose.y = mix(body.y, to.y, t);
  pose.angle = turn(body.angle, to.angle, t);
  return pose;
}

// The dive is timed by physics between the two recorded sound cues.
function stompImpulse(wreck: Wreck) {
  const stomp = wreck.show?.stomp;
  if (!stomp) return;
  if (stomp.strike) return stomp.strike.at;
  const dive = stomp.at + STOMP_WINDUP;
  return wreck.time + 1e-8 >= dive ? dive : stomp.at;
}

/** A new impulse must not start the camera's velocity lead before the input. */
function hasImpulse(a: Wreck, b: Wreck) {
  return (
    a.kicks !== b.kicks ||
    a.abilityReady !== b.abilityReady ||
    a.show?.bounces !== b.show?.bounces ||
    a.show?.calls !== b.show?.calls ||
    a.show?.pinball?.puntAt !== b.show?.pinball?.puntAt ||
    stompImpulse(a) !== stompImpulse(b)
  );
}

function mixReading(a: number | undefined, b: number | undefined, t: number) {
  return a !== undefined && b !== undefined ? mix(a, b, t) : a;
}

/** During possession, stay with the old body's motion up to the actual cut. */
function cameraMotion(
  a: Wreck,
  b: Wreck,
  t: number,
  subject?: { pose: WreckBody; held: boolean },
) {
  if (a.focusId !== b.focusId)
    return subject ? { focusX: subject.pose.x, focusY: subject.pose.y } : {};
  if (subject?.held) return {};
  if (Math.hypot(b.focusX - a.focusX, b.focusY - a.focusY) > CUT_DISTANCE)
    return {};
  const position = {
    focusX: mix(a.focusX, b.focusX, t),
    focusY: mix(a.focusY, b.focusY, t),
  };
  if (hasImpulse(a, b)) return position;
  return {
    ...position,
    velocityX: mixReading(a.velocityX, b.velocityX, t),
    velocityY: mixReading(a.velocityY, b.velocityY, t),
  };
}

// The stage preserves insertion order until a piece retires. Index handles
// only on that cut, or when a vintage recording has a different ordering.
function byHandle(bodies: WreckBody[]) {
  const byId = new Map<number, WreckBody>();
  for (const body of bodies) byId.set(body.id, body);
  return byId;
}

function interpolatePins(a: Float32Array, b: Float32Array, t: number) {
  return a.map((value, i) => mix(value, b[i] ?? value, t));
}

function swing(a: Wreck['tumble'], b: Wreck['tumble'], t: number) {
  if (!a || !b) return a;
  return {
    ...a,
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    angle: turn(a.angle, b.angle, t),
    spin: mix(a.spin, b.spin, t),
    ...(a.reel &&
      b.reel &&
      !a.reel.snap &&
      a.reel.at === b.reel.at && {
        reel: { ...a.reel, xy: interpolatePins(a.reel.xy, b.reel.xy, t) },
      }),
    ...(a.offcut &&
      b.offcut && {
        offcut: {
          x: mix(a.offcut.x, b.offcut.x, t),
          y: mix(a.offcut.y, b.offcut.y, t),
          angle: turn(a.offcut.angle, b.offcut.angle, t),
        },
      }),
    ...(a.driftX !== undefined && {
      driftX: mix(a.driftX, b.driftX ?? a.driftX, t),
      driftY: mix(a.driftY ?? 0, b.driftY ?? a.driftY ?? 0, t),
    }),
    hinges: a.hinges.map((angle, i) => turn(angle, b.hinges[i] ?? angle, t)),
  };
}

/**
 * Blend only pieces that already exist. Captions, crew calls, attachments,
 * effect ledgers, prizes and the cast all belong to the first argument.
 * A replay advances from it. A live view eases back from it by at most
 * one physics tick, so a fresh press still appears on its first paint.
 */
export function betweenBodies(
  a: Wreck,
  b: Wreck,
  t: number,
  pool?: WreckBody[],
) {
  let next: Map<number, WreckBody> | undefined;
  let subject: { pose: WreckBody; held: boolean } | undefined;
  const rolling = !!a.show?.rolling;
  const bodies = a.bodies.map((body, i) => {
    let target: WreckBody | undefined = b.bodies[i];
    if (target?.id !== body.id) {
      next ??= byHandle(b.bodies);
      target = next.get(body.id);
    }
    const focused = body.id === a.focusId;
    const shell = pool && (pool[i] ??= { ...body });
    const pose = interpolateBody(body, target, t, focused, rolling, shell);
    if (focused) subject = { pose, held: pose === body };
    return pose;
  });
  return {
    ...cameraMotion(a, b, t, subject),
    ...(a.road && { road: movingTraffic(a.road, b.road, t) }),
    ...(a.tumble && { tumble: swing(a.tumble, b.tumble, t) }),
    bodies,
  };
}

function movingTraffic(
  a: NonNullable<Wreck['road']>,
  b: Wreck['road'],
  t: number,
) {
  const { van, guest } = a;
  const frame = { ...a };
  if (van && b?.van?.at === van.at)
    frame.van = { ...van, x: mix(van.x, b.van.x, t) };
  if (guest && b?.guest?.at === guest.at)
    frame.guest = {
      ...guest,
      x: mix(guest.x, b.guest.x, t),
      y: mix(guest.y, b.guest.y, t),
      angle: mix(guest.angle, b.guest.angle, t),
    };
  return frame;
}

function interpolateWreck(a: Wreck, b: Wreck, t: number): Wreck {
  if (b.time <= a.time) return a;
  return {
    ...a,
    ...betweenBodies(a, b, t),
    time: mix(a.time, b.time, t),
    abilityAge:
      !a.abilityReady && !b.abilityReady
        ? (mixReading(a.abilityAge, b.abilityAge, t) ?? a.abilityAge)
        : a.abilityAge,
  };
}

/** A completed turn resets to zero on the same beat that awards its score. */
function turnProgress(a: GameState, b: GameState, t: number) {
  if (a.flipActive && b.flips === a.flips + 1) return mix(a.flipProgress, 1, t);
  if (a.flipActive === b.flipActive)
    return mix(a.flipProgress, b.flipProgress, t);
  return a.flipProgress;
}

/** A wing stroke or rescued jump changes velocity on the input tick. */
function flapMotion(a: GameState, b: GameState, t: number, delta: number) {
  if (b.flapPose > a.flapPose)
    return { vx: a.vx, vy: a.vy, flapPose: Math.max(0, a.flapPose - delta) };
  // Keep falling under the old arc right up to the rescuing press.
  const end = !a.savedHop && b.savedHop ? b.savedHop : b;
  return {
    // A fish can kick forward only once it has reached the hooves.
    vx: b.crew?.fish?.ride && !a.crew?.fish?.ride ? a.vx : mix(a.vx, end.vx, t),
    vy: mix(a.vy, end.vy, t),
    flapPose: mix(a.flapPose, b.flapPose, t),
  };
}

/** Interpolate presentation only. Hit stop advances playback but freezes the pose. */
export function replayFrame(
  frames: readonly GameState[],
  at: number,
): GameState {
  const { a, b, t } = framePair(frames, at);
  if (!b) return a;
  const from = a.sceneTime ?? a.time;
  const to = b.sceneTime ?? b.time;
  if (to <= from) return { ...a, time: at, sceneTime: from };
  const result = {
    ...a,
    time: at,
    sceneTime: mix(from, to, t),
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    ...flapMotion(a, b, t, (to - from) * t),
    rotation:
      !a.flipActive && b.flipActive
        ? a.rotation
        : turn(a.rotation, b.rotation, t),
    phaseTime: mix(a.phaseTime, b.phaseTime, t),
    flipProgress: turnProgress(a, b, t),
  };
  if (a.wreck && b.wreck) result.wreck = interpolateWreck(a.wreck, b.wreck, t);
  return result;
}

/** Preserve explicit visual origins, even when several beats share a freeze. */
export function replayEvent(
  event: GameEvent,
  frames: readonly GameState[],
): GameEvent {
  const first = frames[0];
  if (event.sceneTime !== undefined || !first) return event;
  return { ...event, sceneTime: sceneAt(frames, event.time ?? first.time) };
}

/**
 * Seed living effects strictly before the cut. Audio and events exactly on
 * the cut belong to the subsequent playback pass.
 */
export function replayLeadIn(
  events: readonly GameEvent[],
  frames: readonly GameState[],
  first: number,
): GameEvent[] {
  if (!frames.length) return [];
  const scene = sceneAt(frames, first);
  const living: GameEvent[] = [];
  for (const event of events) {
    if (event.time === undefined || event.time >= first) continue;
    const beat = replayEvent(event, frames);
    const time = beat.sceneTime;
    if (time !== undefined && time >= scene - REPLAY_TRAIL && time <= scene)
      living.push(beat);
  }
  return living;
}
