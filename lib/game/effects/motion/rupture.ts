import { smoothStep } from '../../weather/clock';

/** Seconds from detonation until the torn scene admits the cast again. */
export const WALL_SHUT = 1.21;

interface Screen {
  w: number;
  h: number;
  world: { x: number; y: number; scale: { x: number; y: number } };
}

const onscreen = (v: number) => Math.max(0.07, Math.min(0.93, v));

/** Project a detonation from world coordinates, in pixels. Begin at its real
 * live position. Over 420 ms let the tear overtake the tracking camera.
 * Everything is a function of the replay age in seconds. */
export function rupturePose(
  frame: Screen,
  impact: { age: number; x: number; y: number },
  still: boolean,
) {
  const { age } = impact;
  if (still || age < 0 || age >= 1.5) return;
  const { w, h, world } = frame;
  const move = 1 - smoothStep(0.11, 0.42, age);
  const x = onscreen((world.x + world.scale.x * impact.x) / w);
  const y = onscreen((world.y + world.scale.y * impact.y) / h);
  const arrival = smoothStep(0.24, 0.402, age);
  const jump =
    smoothStep(0.265, 0.395, age) * (1 - smoothStep(0.395, 0.564, age));
  const settle =
    Math.sin((age - 0.39) * 23) * Math.exp(-Math.max(0, age - 0.39) * 7);
  return {
    age,
    x: 0.5 + (x - 0.5) * move,
    y: 0.5 + (y - 0.5) * move,
    size: 0.495 + arrival * 0.125 + 0.091 * jump,
    bounce: 0.067 * (1 - arrival) - 0.041 * jump,
    turn: 0.073 * settle,
  };
}
