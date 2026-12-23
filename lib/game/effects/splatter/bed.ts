import { TRACK } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Pour } from './pour';

/** Top of the bed, in track units from the road below. */
export const RIM = TRACK.surface + 2;
/** Second of the splash in which the hooves leave. */
export const OFF = TRACK.compressionTime;

/** Everything a splash may depend on. Time starts at the first contact. */
export interface Impact {
  t: number;
  seed: number;
  /** About one. A clean jump hits harder. */
  power: number;
  /** Back and front hooves, in track units from the road below. */
  feet: readonly [Point, Point];
}

interface Point {
  x: number;
  y: number;
}

/** One half of a splash. Both have their own seed, so they never match. */
export interface Side {
  pour: Pour;
  dir: -1 | 1;
  seed: number;
}

/** Fills one half with liquid for this moment. */
export type Shape = (side: Side, hit: Impact) => void;

/** The lip of liquid that the bed squeezes over its edge. */
export function overflow({ pour, dir }: Side, t: number, height = 26) {
  const up = smoothStep(0, 0.08, t);
  const gone = 1 - smoothStep(0.3, 0.86, t);
  const r = 17 * up * gone;
  pour.link(
    { x: dir * 58, y: RIM + 4, r },
    {
      x: dir * (90 + 26 * up),
      y: RIM - height * up * gone + 38 * (1 - gone),
      r: r * 0.62,
    },
  );
}
