import type { Ability } from '../../catalogue/relics';
import { gesturePhase } from '../../equipment/stunts';
import {
  HOOFBEAT,
  hoofPosition,
  PAW_TIME,
  tauntProgress,
} from '../../catalogue/encores/runway';
import { AIR_TIME } from '../../data/takeoff';
import { TRACK, type GameState } from '../../game-state';
import { passengerTake } from '../../crew/reactions';
import type { Trick } from '../../routine';
import { smoothStep } from '../../weather/clock';
import { sample } from './timelines';

type Stride = ReturnType<typeof sample>;

function mix(a: Stride, b: Stride, amount: number) {
  const keep = 1 - amount;
  for (const [i, angle] of a.legs.entries())
    a.legs[i] = keep * angle + amount * (b.legs[i] ?? angle);
  for (const [i, value] of a.bend.entries())
    a.bend[i] = keep * value + amount * (b.bend[i] ?? value);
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
  for (const [i, value] of a.bend.entries())
    a.bend[i] = value + (beat.bend[i] ?? 0);
  a.head += beat.head;
  a.tail += beat.tail;
  a.x += beat.x;
  a.y += beat.y;
}

// Play the greeting under a trick and behind the landing brace. The
// original Fury flinch is relative to the horse's current pose. The
// stampede gets the full victory kicks, with pitch left to the flight.
function meetGuest(air: Stride, s: GameState) {
  const take = passengerTake(s);
  if (!take) return;
  const { action, progress: t } = take;
  if (action === 'flyby') return accent(air, sample(action, t));
  if (action === 'stampede') {
    const weight = smoothStep(0, 0.18, Math.min(t, 1 - t));
    mix(air, sample(action, t), weight);
    return;
  }
  const reach = Math.sin(t * Math.PI);
  const kiss = action === 'kiss';
  air.head += kiss ? 0.22 * reach : -0.19 * Math.sin(3 * Math.PI * t);
  air.x += (kiss ? 7 : -4) * reach;
}

// Tread air at the apex, then jam all four hooves down just in time to
// hand off to the articulated crash. A low take-off is never a descent.
function soar(s: GameState) {
  const age = s.phaseTime;
  if (age < 0.7) return sample('spring', age);
  const air = sample('paddle', (age - 0.7) % 0.82);
  meetGuest(air, s);
  if (s.vy <= 0 || s.y < -268) return air;
  const depth = Math.max(0, 1 + s.y / 268);
  const amount = smoothStep(0, 0.18, depth) * smoothStep(0, 65, s.vy);
  return mix(air, sample('brace', depth), amount);
}

// The simulation owns the whole-body pitch. Time each limb and the
// neck against the prop's turn fraction, including on a wound-up turn.
const turnTrack: Record<Ability, Parameters<typeof sample>[0]> = {
  spring: 'somersault',
  blackhole: 'somersault',
  carbon: 'somersault',
  flush: 'somersault',
  disco: 'somersault',
  eject: 'eject',
  honk: 'eggRoll',
  ghost: 'phase',
  dynamite: 'blast',
  dentures: 'chomp',
  frog: 'lick',
  cod: 'jab',
};

// The judged flourish and the player's wind still have their full
// travel in ponyPose. Leave them room at the hips. In a split, protect
// the outward kick only. In a layback, start the leading foot forward.
function sharedLeg(trick: Trick, index: number, angle: number) {
  if (trick === 'layback' && index === 3) return Math.min(-0.56, angle);
  if (trick !== 'star' && trick !== 'axel' && trick !== 'bean')
    return angle * 0.65;
  const outward = index < 2 ? angle > 0 : angle < 0;
  if (!outward) return angle;
  return angle * (trick === 'star' ? 0.15 : 0.45);
}

function gesture(s: GameState) {
  const track = s.reactive ? turnTrack[s.ability] : 'somersault';
  const pose = sample(track, gesturePhase(s));
  const trick = s.routine?.active?.trick;
  if (track === 'somersault' || !trick || trick === 'tuck') return pose;
  for (const [i, angle] of pose.legs.entries())
    pose.legs[i] = sharedLeg(trick, i, angle);
  return pose;
}

function fly(s: GameState) {
  const pose = soar(s);
  if (s.flipActive) {
    const t = s.flipProgress;
    mix(pose, gesture(s), smoothStep(0, 0.135, Math.min(t, 1 - t)));
  }
  if (s.flapPose > 0) accent(pose, sample('flap', 0.45 - s.flapPose));
  const input = s.airAct;
  if (input?.wing === 'honk' || input?.wing === 'spit') {
    const age = s.phaseTime - input.wingAt;
    if (age >= 0 && age < 0.48) accent(pose, sample(input.wing, age));
  }
  return pose;
}

function waiting(time: number) {
  const paw = sample('paw', time % PAW_TIME);
  const t = tauntProgress(time);
  if (t === undefined) return paw;
  return mix(paw, sample('taunt', t), smoothStep(0, 0.15, Math.min(t, 1 - t)));
}

function gallop(x: number) {
  const steps = hoofPosition(x);
  return sample('gallop', (steps % 4) / 4);
}

// The count finishes on the first stride. Ease into the paw while the
// player reads the pads, then carry the interrupted pose into the push.
// A quick JUMP can leave the ground part way through that same push.
function runway(s: GameState, x: number, time: number) {
  const start = s.startLine;
  if (!start) return s.firstRun ? waiting(time) : gallop(x);
  const at = start.move ?? time;
  const hold =
    smoothStep(0, 0.24, at - start.go) *
    smoothStep(HOOFBEAT * 0.75, 0, x - TRACK.start);
  if (!hold) return gallop(x);
  if (hold === 1) return waiting(at);
  return mix(gallop(x), waiting(at), hold);
}

function vault(u: number, vy: number) {
  const leap = sample('vault', Math.max(0, u));
  leap.body = Math.max(-0.22, Math.min(0.3, vy / 2500));
  return leap;
}

// Catch the unguided hop where RUN found it. The new arc starts at
// once, while the limbs gather from their last reach into the new one.
function takeoff(s: GameState, time: number) {
  const t = s.phaseTime;
  const { launchSpan, savedHop } = s;
  const u = !launchSpan
    ? t / 0.7
    : (s.contentVersion ?? 0) >= 11
      ? t / AIR_TIME
      : 1 - (TRACK.trampoline - s.x) / launchSpan;
  let leap = vault(u, s.vy);
  if (savedHop && t - savedHop.at < 0.18) {
    const from = vault(savedHop.at / 0.7, savedHop.vy);
    leap = mix(from, leap, smoothStep(0, 0.18, t - savedHop.at));
  }
  if (t >= 0.12) return leap;
  // The planted foot belongs to the jump, even if the other thumb
  // saves it before the last stride has finished.
  const lastStep = launchSpan
    ? TRACK.trampoline - launchSpan - (savedHop ? savedHop.vx * savedHop.at : 0)
    : s.x - s.vx * t;
  return mix(runway(s, lastStep, time - t), leap, smoothStep(0, 0.12, t));
}

/** Four contacts per cycle. Move by hoofbeats until the jump commits,
 * then use the span left on this jump, including an early JUMP rescued
 * by RUN. Waiting for the first input freezes distance but not pawing. */
export function gaitTrack(s: GameState, time: number) {
  switch (s.phase) {
    case 'countdown':
      return sample('count', s.phaseTime);
    case 'runup':
      return runway(s, s.x, time);
    case 'approach':
      return takeoff(s, time);
    case 'compression':
      return sample('squash', s.phaseTime);
    case 'flight':
      return fly(s);
    default:
      return;
  }
}
