import { PHYSICS, type GameState } from '../game-state';
import type { Ability } from '../catalogue/relics';
import { signature } from './second';

type Launch = Pick<
  GameState,
  'vx' | 'vy' | 'flapPose' | 'y' | 'crew' | 'flips' | 'rings'
>;
type Performance = (s: Launch, strength: number) => void;

// Changing the flight path does not change the guest's catch window.
// A capped, diminishing lift rules out permanent flight from one button.
const actions: Record<Ability, Performance> = {
  spring(s) {
    // This is the acrobatic set. Count the completed turns on the spine,
    // then unload them at impact without throwing off the low spiral.
    s.flapPose = Math.max(s.flapPose, 0.12);
  },
  eject(s, k) {
    s.vy -= 61 * k;
    s.vx += 12;
  },
  honk(s, k) {
    s.vx += 37 + Math.min(4, s.crew?.team.length ?? 0) * 19;
    s.vy -= 14 * k;
  },
  ghost(s) {
    const drop = Math.max(0, -s.vy);
    s.vy += Math.min(29, drop * 0.4);
    s.vx += 81 + Math.min(84, drop * 0.5);
  },
  blackhole(s, k) {
    s.vx += 36 + Math.min(4, s.rings.length) * 14;
    if (s.vy > 0) s.vy -= 20 * k;
  },
  dynamite(s) {
    s.vx += s.vy < 0 ? 132 : 77;
    s.vy *= s.vy < 0 ? 0.88 : 1;
  },
  dentures(s) {
    s.vx += s.y < -215 ? 89 : 48;
    if (s.vy < -50) s.vy += 15;
  },
  carbon(s, k) {
    const copied = s.flapPose > 0;
    s.vx += copied ? 80 : 39;
    if (copied) s.vy -= PHYSICS.flapLift * k;
  },
  flush(s, k) {
    s.vx += 49;
    s.vy -= Math.max(0, Math.min(72, s.vy * 0.64)) * k;
  },
  disco(s, k) {
    s.vx += 21 + Math.min(s.flips, 4) * 22;
    if (s.flips % 2) s.vy -= 38 * k;
  },
  frog(s, k) {
    s.vx += 31 + (s.rings.length ? 42 : 0);
    s.vy -= s.vy < 0 ? 21 * k : 0;
  },
  cod(s, k) {
    const dive = Math.max(0, s.vy);
    s.vx += 52 + Math.min(85, dive * 0.4);
    s.vy -= Math.min(52, dive * 0.51) * k;
  },
};

function strength(flips: number) {
  return 1 / (1 + Math.max(0, flips - 1) * 0.52);
}

/** Ask the equipped move for its own lift, without spending it, copying
 * the whole game, or applying it twice to a rotation already in flight. */
export function spinVelocity(s: GameState, wing: boolean) {
  let vy = s.vy;
  if (wing) {
    if (s.equipment.includes('udder')) vy -= PHYSICS.udderLift;
    vy -= PHYSICS.flapLift * s.mod.flap;
  }
  if (s.flipActive || !signature(s)) return vy;
  const { y, crew, flips, rings } = s;
  const pose = {
    y,
    crew,
    flips,
    rings,
    vx: s.vx,
    vy,
    flapPose: wing ? 1 : s.flapPose,
  };
  actions[s.ability](pose, strength(flips));
  return pose.vy;
}

/** Spend an airborne move. Apply its velocity change and post its sound once. */
export function launchStunt(s: GameState) {
  const move = signature(s);
  if (!move) return;
  actions[s.ability](s, strength(s.flips));
  s.events.push({
    kind: 'crew',
    x: s.x,
    y: s.y,
    sound: move.cue,
    value: 0.56,
    move: true,
  });
}

/** Use the existing trick clock to keep passenger and style judging exact.
 * Only a couple of these moves actually rotate through a somersault. */
const turns: Record<Ability, (u: number, arch: number) => number> = {
  spring: (u) => 2 * Math.PI * u,
  eject: (u, arch) => -0.97 * arch * (1 - u),
  honk: (u, arch) => Math.sin(u * Math.PI * 5) * arch * 0.18,
  ghost: (_, arch) => 0.43 * arch,
  blackhole: (u) => Math.PI * 2 * u * u,
  dynamite: (u, arch) => -0.28 * arch + Math.sin(21 * u) * 0.1 * arch,
  dentures: (u, arch) => Math.sin(u * Math.PI * 3) * 0.51 * arch,
  carbon: (u) => Math.PI * 2 * u,
  flush: (u) => 2 * Math.PI * (1 - (1 - u) ** 3),
  disco: (u) => 4 * Math.PI * u,
  frog: (u, arch) => -Math.sin(Math.PI * u * 2) * 0.4 * arch,
  cod: (u, arch) => -0.63 * Math.sin(3 * Math.PI * u) * arch,
};

const spins = new Set<Ability>([
  'spring',
  'blackhole',
  'carbon',
  'flush',
  'disco',
]);
/** Strike within the first five frames on a 15 Hz phone, then ease the
 * muzzle and hooves back into flight. Give full turns the entire arc. */
export function gesturePhase(s: GameState) {
  const t = s.flipProgress;
  if ((s.contentVersion ?? 0) < 11 || !s.reactive || spins.has(s.ability))
    return t;
  // The parabolic follow-through is tangent to the attack at 9/16.
  if (t <= 9 / 16) return 1.28 * t;
  return 1 - (1 - t) ** 2 * ((1.28 * 8) / 7);
}

/** Body roll in radians at the current point in the flight trick. */
export function stuntAngle(s: GameState) {
  const t = gesturePhase(s);
  return signature(s)
    ? turns[s.ability](t, Math.sin(Math.PI * t))
    : Math.PI * 2 * s.flipProgress;
}

/** Pickup reach in course pixels, including a tongue or gravity assist. */
export function catchRadius(s: GameState) {
  const radius = 92 * s.mod.reach;
  if (!s.flipActive || !signature(s)) return radius;
  if (s.ability === 'blackhole') return radius + 218;
  if (s.ability === 'frog') return radius + 151;
  if (s.ability === 'dentures') return radius + 86;
  return radius;
}
