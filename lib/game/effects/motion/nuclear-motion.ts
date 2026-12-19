import { clamp, ease } from './easing';
import type { CarnageCue } from '../../catalogue/escalation';
import { ESCALATION_AT, NUCLEAR_LIFE } from '../../catalogue/escalation';

export { NUCLEAR_LIFE } from '../../catalogue/escalation';
/**
 * Seconds after the blast at which the pony drops into its duck. The crouch
 * eases in over the next 0.28 s and the settling hop follows 0.55 s later.
 */
export const NUCLEAR_DUCK = 3.5;

/** A single recorded blast, sampled directly even when a replay starts midway. */
export function nuclearPose(
  cue: CarnageCue,
  time: number,
  reduced = false,
  live = false,
) {
  const age = time - cue.at;
  if (cue.kind !== 'nuclear' || age < 0 || age >= NUCLEAR_LIFE) return null;
  const y = cue.airmail ? 0 : cue.y;
  const grow = ease(age / 1.15);
  const fade = 1 - ease((age - 4.5) / 1.7);
  // The shipped mushroom must clear the sky for the encore. The
  // player's own dynamite still carries its independent helmet clock.
  const delivered = live && !!cue.airmail;
  const duckAge = delivered ? time - ESCALATION_AT + 3.82 : age;
  const duckY = reduced
    ? -19
    : (Math.min(-140, y - 140) + 19) *
        (1 - ease((duckAge - NUCLEAR_DUCK) / 0.55)) -
      19 -
      Math.sin(ease((duckAge - NUCLEAR_DUCK - 0.55) / 0.4) * Math.PI) * 12;
  const helmetSeat = duckY - 36;
  return {
    id: cue.id,
    age,
    at: time,
    still: reduced,
    delivered,
    duckAge,
    x: cue.x,
    y,
    width: 620 * (0.16 + grow * 0.84) * (1 + Math.max(0, age - 1.15) * 0.025),
    height: 735 * (0.08 + grow * 0.92),
    alpha: ease(age / 0.12) * fade,
    cloudY: y - Math.max(0, age - 1.15) * 12,
    radius: 50 + Math.pow(clamp(age / 1.9), 0.7) * 850,
    shock: reduced ? 0 : (1 - ease(age / 1.9)) * ease(age / 0.06),
    glow: reduced ? 0 : Math.exp(-age * 2.7) * ease(age / 0.04),
    duck:
      ease((duckAge - NUCLEAR_DUCK) / 0.28) * (1 - ease((duckAge - 5.5) / 0.7)),
    duckY,
    helmetY:
      helmetSeat +
      (reduced ? 0 : (1 - clamp((duckAge - 4.1) / 0.35)) ** 2) *
        (Math.min(-1600, y - 1600) - helmetSeat),
  };
}

/** Distant fallout rolls along the horizon, as large on a lunar close-up as
 * on a multi-mile tracking shot. Return a transform in camera world units. */
export function skyline(
  frame: {
    w: number;
    h: number;
    world: { x: number; y: number; scale: { x: number } };
  },
  age: number,
  still: boolean,
) {
  const { w, h, world } = frame;
  const zoom = world.scale.x;
  const drift = still ? 0 : ease(age / 5.6);
  const x = w * (0.64 - 0.4 * drift);
  const y = h * (0.96 - 0.09 * drift);
  const scale = Math.min((h * 0.91) / 735, (w * 0.88) / 620) / zoom;
  return { x: (x - world.x) / zoom, y: (y - world.y) / zoom, scale };
}
