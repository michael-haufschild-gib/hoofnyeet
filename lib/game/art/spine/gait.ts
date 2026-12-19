import { HOOFBEAT } from '../../catalogue/encores/runway';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { sample } from './timelines';

type Stride = ReturnType<typeof sample>;

function mix(a: Stride, b: Stride, amount: number) {
  const keep = 1 - amount;
  for (const [i, angle] of a.legs.entries())
    a.legs[i] = keep * angle + amount * (b.legs[i] ?? angle);
  if (amount >= 0.5) a.folded = b.folded;
  a.body = keep * a.body + amount * b.body;
  a.head = keep * a.head + amount * b.head;
  a.tail = keep * a.tail + amount * b.tail;
  a.x = keep * a.x + amount * b.x;
  a.y = keep * a.y + amount * b.y;
  return a;
}

// A fresh tap moves the neck even in a rotating tuck. This layer is
// relative, so neither arm of a two-button chord cancels the other.
function accent(a: Stride, beat: Stride) {
  for (const [i, angle] of a.legs.entries())
    a.legs[i] = angle + (beat.legs[i] ?? 0);
  a.head += beat.head;
  a.tail += beat.tail;
  a.x += beat.x;
  a.y += beat.y;
}

// Tread air at the apex, then jam all four hooves down just in time to
// hand off to the articulated crash. A low take-off is never a descent.
function soar(s: GameState) {
  const age = s.phaseTime;
  if (age < 0.7) return sample('spring', age);
  const air = sample('paddle', (age - 0.7) % 0.82);
  if (s.vy <= 0 || s.y < -268) return air;
  const depth = Math.max(0, 1 + s.y / 268);
  const amount = smoothStep(0, 0.18, depth) * smoothStep(0, 65, s.vy);
  return mix(air, sample('brace', depth), amount);
}

function fly(s: GameState) {
  const pose = soar(s);
  if (s.flipActive) {
    const t = s.flipProgress;
    mix(
      pose,
      sample('somersault', t),
      smoothStep(0, 0.135, Math.min(t, 1 - t)),
    );
  }
  if (s.flapPose > 0) accent(pose, sample('flap', 0.45 - s.flapPose));
  const input = s.airAct;
  if (input?.wing === 'honk' || input?.wing === 'spit') {
    const age = s.phaseTime - input.wingAt;
    if (age >= 0 && age < 0.48) accent(pose, sample(input.wing, age));
  }
  return pose;
}

function gallop(x: number) {
  const steps = Math.max(0, x - TRACK.start) / HOOFBEAT;
  return sample('gallop', (steps % 4) / 4);
}

// Turn off the track on the weight-bearing hoof, even if the second thumb
// lands in the middle of a stride. Keep the motion seekable from x alone.
function takeoff(s: GameState) {
  const t = s.phaseTime;
  const u = s.launchSpan
    ? 1 - (TRACK.trampoline - s.x) / s.launchSpan
    : t / 0.7;
  const leap = sample('vault', Math.max(0, u));
  leap.body = Math.max(-0.22, Math.min(0.3, s.vy / 2500));
  if (t >= 0.12) return leap;
  const lastStep = s.launchSpan
    ? TRACK.trampoline - s.launchSpan
    : s.x - s.vx * t;
  return mix(gallop(lastStep), leap, smoothStep(0, 0.12, t));
}

/** Four contacts per cycle. Move by hoofbeats until the jump commits,
 * then use the span left on this jump, including an early JUMP rescued
 * by RUN. Waiting for the first input freezes distance but not pawing. */
export function gaitTrack(s: GameState, time: number) {
  switch (s.phase) {
    case 'countdown':
      return sample('count', s.phaseTime);
    case 'runup':
      return s.firstRun ? sample('paw', time % 4.2) : gallop(s.x);
    case 'approach':
      return takeoff(s);
    case 'compression':
      return sample('squash', s.phaseTime);
    case 'flight':
      return fly(s);
    default:
      return;
  }
}
