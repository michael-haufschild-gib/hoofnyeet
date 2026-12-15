import { noise } from '../escalation';

/** Belly socket, seven folding links and the organ at the tip. */
export const GUT_PINS = 9;

const cast = [
  'captain',
  'aceLiver',
  'parasol',
  'strayEye',
  'platelet',
  'captain',
  'intestines',
] as const;

/** One tick of an airborne cord. Local coordinates relative to torso centre.
 * Two consecutive arrays suffice for both physics and backwards playback. */
export interface Entrails {
  readonly guest: (typeof cast)[number];
  readonly at: number;
  readonly twitch: number;
  readonly vx: number;
  readonly vy: number;
  readonly xy: Float32Array;
  readonly previous: Float32Array;
}

/** No draw from the simulation dice. Starting a routine changes the time
 * we spring the joke, never the animal or the order of the gates. */
export function stowaway(seed: number) {
  return cast[Math.floor(cast.length * noise(seed, 321))] ?? cast[0];
}

/** The internal passenger has misgivings when the ground comes up. */
export function cargoFace(rope: Entrails, time: number, low: boolean) {
  if (rope.guest !== 'captain') return rope.guest;
  if (low) return 'screaming';
  if (time - rope.at < 0.45) return 'captain';
  const spin = time - rope.twitch;
  if (spin < 0.32) return 'screaming';
  if (spin < 0.85 || (time - rope.at) % 1.83 > 1.15) return 'queasy';
  return 'captain';
}

/** Simulated nodes, recorded film and vertex strips have exactly the same
 * layout. Guard that invariant here, before a bad index enters WebGL. */
export function pinAt(xy: Float32Array, index: number) {
  const value = xy[index];
  if (value === undefined)
    throw new RangeError('Missing intestinal pin ' + index);
  return value;
}
