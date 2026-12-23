import { noise } from '../catalogue/escalation';
import {
  pinAt,
  GUT_PINS,
  stowaway,
  type Entrails,
} from '../catalogue/encores/offal';
import type { GameState } from '../game-state';

// Eight links and a weighted distal guest. All forces are in the pony's
// translating, nonrotating frame. Air drag on the baggage is differential.
const last = (GUT_PINS - 1) * 2;
function belly(xy: Float32Array, s: GameState) {
  const a =
    s.rotation +
    (s.flipActive ? 0 : Math.max(-0.22, Math.min(0.3, s.vy / 2500)));
  const c = Math.cos(a),
    p = Math.sin(a);
  xy[0] = -13 * c - 22 * p;
  xy[1] = 22 * c - 13 * p;
}

function birth(s: GameState): Entrails {
  const xy = new Float32Array(last + 2);
  belly(xy, s);
  for (let i = 2; i <= last; i += 2) {
    xy[i] = pinAt(xy, 0) - i * 1.3;
    xy[i + 1] = pinAt(xy, 1) + i * 0.87;
  }
  return {
    guest: stowaway(s.seed),
    at: s.phaseTime,
    twitch: -2,
    xy,
    previous: xy,
    vx: s.vx,
    vy: s.vy,
  };
}

function tug(speed: number) {
  return Math.max(-430, Math.min(430, speed));
}

function drift(s: GameState, rope: Entrails, dt: number) {
  const { xy, previous, vx, vy } = rope;
  const result = new Float32Array(last + 2);
  belly(result, s);
  const drag = Math.exp(-dt * 2.53);
  const t = s.phaseTime;
  const gust = dt * dt * (s.vx * 1.85 + 880);
  const drop = dt * dt * (3150 - Math.min(s.vy * 1.89, 2900));
  const xKick = tug(vx - s.vx) * dt;
  const yKick = tug(vy - s.vy) * dt;
  for (let i = 2; i <= last; i += 2) {
    const wave = t * 10 - i * 0.71;
    result[i] =
      pinAt(xy, i) +
      (pinAt(xy, i) - pinAt(previous, i)) * drag +
      xKick -
      gust +
      dt * dt * 2050 * Math.sin(wave);
    result[i + 1] =
      pinAt(xy, i + 1) +
      (pinAt(xy, i + 1) - pinAt(previous, i + 1)) * drag +
      yKick +
      drop +
      dt * dt * 3150 * Math.cos(wave * 0.93);
  }
  const tizz = rope.guest === 'parasol' ? -7900 : 2300 * Math.sin(7 * t);
  result[last + 1] = pinAt(result, last + 1) + dt * dt * tizz;
  return result;
}

// Position based constraints. Pin the first pair, allow the accordion to
// recoil and pass a little less force into the heavy organ than the cord.
function couple(xy: Float32Array, i: number, segment: number) {
  const dx = pinAt(xy, i) - pinAt(xy, i - 2),
    dy = pinAt(xy, i + 1) - pinAt(xy, i - 1);
  const length = Math.sqrt(dx * dx + dy * dy);
  const howFar = 1 - segment / Math.max(0.01, length);
  const into = i === last ? 0.67 : 0.5;
  const out = i === 2 ? 1 : 1 - into;
  if (i > 2) {
    xy[i - 2] = pinAt(xy, i - 2) + dx * howFar * into;
    xy[i - 1] = pinAt(xy, i - 1) + dy * howFar * into;
  }
  xy[i] = pinAt(xy, i) - dx * howFar * out;
  xy[i + 1] = pinAt(xy, i + 1) - dy * howFar * out;
}

/** Keep the belly pinned while the heavier last link drags along the road. */
export function solveCord(
  xy: Float32Array,
  segment: number,
  clearance: number,
) {
  for (let n = 0; n < 5; n++) {
    for (let i = last; i > 0; i -= 2) couple(xy, i, segment);
    for (let i = 2; i <= last; i += 2) {
      couple(xy, i, segment);
      xy[i + 1] = Math.min(clearance - (i === last ? 32 : 9), pinAt(xy, i + 1));
    }
  }
}

function spill(s: GameState, before: Entrails, dt: number) {
  const t = s.phaseTime;
  const xy = drift(s, before, dt);
  const pull =
    Math.abs(s.vy - before.vy) > 130 || (s.flipActive && s.flipProgress < 0.06);
  const twitch = pull ? t : before.twitch;
  const pop = Math.min(1, (t - before.at) * 4.9);
  const kick = Math.max(0, 1 - (t - twitch) * 2.67);
  const flex = 16.3 + 3 * Math.sin(t * 5.1) + 4.3 * kick;
  const segment = 3.1 + (flex - 3.1) * pop;
  solveCord(xy, segment, 56 - s.y);
  return {
    guest: before.guest,
    at: before.at,
    twitch,
    xy,
    previous: before.xy,
    vx: s.vx,
    vy: s.vy,
  };
}

function overdue(s: GameState) {
  const when = noise(s.seed, 182);
  if (s.flipActive && s.flipProgress > 0.22) return true;
  if (s.flapPose > 0 || s.rings.length) return s.phaseTime > 0.3;
  return s.phaseTime > 0.19 + 0.98 * when;
}

/** A separate, one-way physical system. It reads turn angle, impulses and
 * velocity. The pony never receives a force or loses a gate to the rope. */
export function unspool(s: GameState, dt: number) {
  const crew = s.crew;
  if (!crew || (s.contentVersion ?? 0) < 9) return;
  if (!crew.entrails && !overdue(s)) return;
  const before = crew.entrails ?? birth(s);
  const entrails = spill(s, before, dt);
  s.crew = { ...crew, entrails };
}
