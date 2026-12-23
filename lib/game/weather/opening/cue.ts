import { shareSky } from '../../acts/curtain';
import { PHYSICS, TRACK, type GameState } from '../../game-state';
import type { WeatherCamera } from '../framing';
import { smoothStep } from '../clock';

type Window = Pick<WeatherCamera, 'w' | 'h' | 'hudInset' | 'reduced'>;

function windUp(s: GameState) {
  const stride = smoothStep(TRACK.start, TRACK.trampoline, s.x);
  const pace = smoothStep(PHYSICS.minSpeed, PHYSICS.maxSpeed, s.speed);
  return 0.2 * pace + 0.24 * stride;
}

function clench(s: GameState) {
  if (s.phase === 'runup') return windUp(s);
  if (s.phase === 'approach') {
    const tension = windUp(s);
    return tension + (0.65 - tension) * smoothStep(0, 0.49, s.phaseTime);
  }
  if (s.phase === 'compression')
    return 0.65 + 0.35 * smoothStep(0, TRACK.compressionTime, s.phaseTime);
  const release = 1 - smoothStep(0.013, 0.42, s.phaseTime);
  if (!s.failed) return release;
  return release * (s.jumpMiss === 'post' ? windUp(s) : 0.65);
}

function answer(s: GameState) {
  const crew = s.crew;
  if (!crew || s.phase !== 'flight') return 0;
  const pass = crew.gate === 1 && crew.last?.points ? crew.last.at : -2;
  const wing = crew.bubble?.won ? crew.bubble.at : -2;
  const t = s.phaseTime - Math.max(pass, wing);
  return smoothStep(0, 0.063, t) * (1 - smoothStep(0.068, 0.43, t));
}

function visible(s: GameState) {
  if (s.phase === 'runup') return !s.firstRun && s.phaseTime > 0;
  if (s.phase === 'flight') return s.phaseTime < 2.42;
  if (s.phase === 'landing') return s.failed && s.phaseTime < 0.78;
  return s.phase === 'approach' || s.phase === 'compression';
}

// Both jump controls can leave GO on the first tick. Follow the first
// strides across the phase change. A guided leap covers the whole track,
// so continue at walking pace from takeoff or from the mid-hop rescue.
function arrival(s: GameState) {
  if (s.phase !== 'runup' && s.phase !== 'approach') return 1;
  let x = s.x;
  if (s.launchSpan !== undefined) {
    const age = s.phaseTime - (s.savedHop?.at ?? 0);
    x = TRACK.trampoline - s.launchSpan + PHYSICS.minSpeed * age;
  }
  return smoothStep(TRACK.start, TRACK.start + 0.52 * PHYSICS.minSpeed, x);
}

// An early crash gives the machine a little kick and then jams it shut.
function outcome(age: number, missed: boolean, quiet: boolean) {
  if (quiet) return Number(age >= 0 && !missed);
  if (!missed) return smoothStep(0.066, 0.42, age);
  return (
    0.29 * smoothStep(0.02, 0.18, age) * (1 - smoothStep(0.187, 0.41, age))
  );
}

/** The real sprint winds the prop, compression trips it and flight or a
 * failed landing selects the result. Pure poses keep backwards seeks exact. */
export function matineeCue(s: GameState, now: number, quiet: boolean) {
  if (!visible(s)) return;
  const missed = s.phase === 'landing';
  const age = missed || s.phase === 'flight' ? s.phaseTime : -1;
  const enter = arrival(s);
  const leave = missed
    ? smoothStep(0.44, 0.78, age)
    : smoothStep(1.86, 2.42, age);
  const hit = smoothStep(0.0, 0.19, age) * (1 - smoothStep(0.19, 0.76, age));
  const power = missed ? 0.16 : 0.5 + 0.5 * s.quality;
  const active = Number(!quiet);
  const roll = active * answer(s);
  // Give the punchline room while the bed dips. Even a short rescued
  // leap crosses the same last quarter of the track.
  const tuck = quiet
    ? 0.72
    : smoothStep(TRACK.trampoline * 0.75, TRACK.trampoline, s.x) *
      (1 - smoothStep(0.22, 0.72, age));
  // Freeze all continuous motion when reduced. Only the illustration's
  // before/after exposure and its quiet opacity envelope remain.
  return {
    age,
    // The renderer supplies scene time for both live and replay. The
    // start-line marker expires at contact while the show is still on.
    t: quiet ? 0 : now,
    press: quiet ? 0.25 : clench(s),
    hit: active * hit * power,
    open: outcome(age, missed, quiet),
    power,
    missed,
    roll,
    tuck,
    share: shareSky(s, quiet),
    quiet,
    droop: active * Number(missed) * smoothStep(0.051, 0.544, age),
    travel: active * smoothStep(0.02, 0.91, age),
    rise: active * enter * (1 - enter),
    fade: enter * (1 - leave),
    seed: s.seed >>> 0,
  };
}

/** Animated quantities shared by a single program and the actors it moves. */
export type Cue = NonNullable<ReturnType<typeof matineeCue>>;

// Leave a lane for the tooth that shoots up from a perfect launch.
function leftLane(w: number, tuck: number, air: number) {
  const start = w * 0.137;
  const room = Math.max(0, Math.min(w * 0.22, 124) - start);
  return start + room * tuck + w * 0.045 * air;
}

/** Square in the gap above the track. During takeoff it retreats left of the
 * first rider and below the HUD. Lower density physically bounds fill cost. */
export function matineeFrame(r: Window, q: Cue, density: number) {
  const tall = r.h > r.w * 1.07;
  const air = q.missed ? 0 : q.travel;
  const raw = Math.min(r.w * (tall ? 0.9 : 0.395), r.h * (tall ? 0.46 : 0.54));
  const budget = density < 0.52 ? 0.88 : 1;
  const span = Math.min(472, raw) * budget;
  const pocket = 1 - smoothStep(490, 720, r.h);
  const size =
    span *
    (1 - 0.64 * q.rise - 0.23 * air + 0.049 * q.hit + 0.088 * q.roll) *
    (1 - q.tuck * (tall ? 0.16 + 0.16 * pocket : 0.09));
  const drift = q.quiet ? 0 : Math.sin(q.t * 1.42) * 0.025;
  const floor = Math.min(r.h * 0.164, r.hudInset);
  // On wide phones the pony and the bounce caption both pass through
  // the left quarter. Keep the prop above the tail until both go by.
  const y = tall
    ? Math.max(floor + span * 0.39, r.h * 0.319) -
      span * (0.101 * air + (0.11 + 0.1 * pocket) * q.tuck)
    : r.h * 0.29 + span * (0.072 * q.tuck + 0.105 * air);
  const x = tall
    ? r.w * (0.481 - 0.184 * air + (0.12 + 0.035 * pocket) * q.hit)
    : leftLane(r.w, q.tuck, air);
  const frame = {
    x: Math.max(size * 0.51, x + drift * span),
    y: y + span * (drift * 0.62 - 0.27 * q.rise + 0.113 * q.droop),
    size,
  };
  if (tall && q.share) {
    frame.x += (r.w * 0.25 - frame.x) * q.share;
    frame.y += (r.h * 0.26 - frame.y) * q.share;
    frame.size += (Math.min(size, r.w * 0.47 * budget) - size) * q.share;
  }
  return frame;
}
