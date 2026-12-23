import { vaultCarry } from '../../acts/vault';
import { GOLD_QUALITY } from '../../data/takeoff';
export { GOLD_QUALITY };
import {
  PHYSICS,
  TRACK,
  type GameState,
  type jumpTarget,
} from '../../game-state';

type Takeoff = Pick<
  GameState,
  'quality' | 'speed' | 'vault' | 'contentVersion'
>;

/** World units between stride beats. Shared by the four-hoof gallop and audio. */
export const HOOFBEAT = 34;

/** The four feet cycle by distance, including when a cut opens mid-run. */
export function hoofPosition(x: number) {
  return Math.max(0, x - TRACK.start) / HOOFBEAT;
}

/** A hoof-width of gold in the middle of the board. No frame-perfect
 * bullseye required. The two sides of the stripe have identical physics. */
export const GOLD_RADIUS = TRACK.width * 0.5 * (1 - GOLD_QUALITY);

/** Only paint the part of the target that can be reached before the post. */
export function goldBand(gate: ReturnType<typeof jumpTarget>) {
  const left = Math.max(gate.start, gate.center - GOLD_RADIUS);
  const right = Math.min(gate.end, gate.center + GOLD_RADIUS);
  return right > left ? { left, right } : undefined;
}

/** Launch strength from zero to one. The board position and gallop both count. */
export function launchPower(s: Takeoff) {
  const speed =
    (s.speed - PHYSICS.minSpeed) /
    (PHYSICS.maxSpeed - PHYSICS.minSpeed - PHYSICS.decay * 0.15);
  const strike = Math.min(1, Math.max(0, s.quality / GOLD_QUALITY));
  const power =
    strike *
    (0.48 + 0.52 * strike) *
    (0.63 + 0.37 * Math.min(1, Math.max(0, speed)));
  // Tricks can recover part of a weak strike. Preserve the advantage of
  // better timing even when both vault controls are hammered every tick.
  const room = (s.contentVersion ?? 0) >= 11 ? 1 - power : 1;
  return Math.min(1, power + vaultCarry(s.vault) * room);
}

/** Reserve 100 for full pace and a genuine hit. A millimetre outside the
 * target must not contradict an EARLY or LATE verdict via rounding. */
export function launchPercent(s: Takeoff) {
  const power = launchPower(s);
  return power === 1 ? 100 : Math.min(99, Math.round(power * 100));
}

/** Ground speed in Rapier metres per second. */
export function carry(power: number) {
  return 12 + 20 * power;
}

/** One loop of Buttercup pawing the dirt before the first RUN. */
export const PAW_TIME = 4.2;

/** Every other time she plants her front hoof, she shows off, then snorts. */
export function tauntProgress(time: number) {
  const beat = ((time % (2 * PAW_TIME)) - 2.62) / 1.4;
  return beat >= 0 && beat < 1 ? beat : undefined;
}
