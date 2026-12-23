import type { Hour } from '../../acts/hours';
import type { WorldId } from '../../content';
import type { GameState } from '../../game-state';

/** Light at the top and the bottom of the sky, multiplied into the paint,
 * and what glows along the horizon. */
interface Light {
  high: readonly [r: number, g: number, b: number];
  low: readonly [r: number, g: number, b: number];
  glow: readonly [r: number, g: number, b: number];
  /** How much of the light in windows and lamps stays on. */
  lamps: number;
}

// Only the painted landscape changes. The cast and the track stay lit like
// a stage.
const LIGHTS: Record<Exclude<Hour, 'day'>, Light> = {
  dusk: {
    high: [0.44, 0.3, 0.62],
    low: [0.86, 0.54, 0.54],
    glow: [0.62, 0.26, 0.08],
    lamps: 0.5,
  },
  midnight: {
    high: [0.16, 0.2, 0.46],
    low: [0.36, 0.44, 0.76],
    glow: [0.06, 0.16, 0.3],
    lamps: 1,
  },
  witching: {
    high: [0.4, 0.22, 0.62],
    low: [0.6, 0.62, 0.66],
    glow: [0.12, 0.42, 0.06],
    lamps: 0.7,
  },
};

/** A sun that never sets, or a sky full of yellow that no night can dim. */
const NO_NIGHT: ReadonlySet<WorldId> = new Set([
  'farm',
  'glue',
  'radio',
  'hatchery',
  'noon',
]);

/** The light on this round's landscape. By day there is nothing to change. */
export function lightAt({
  bill,
  world,
}: Pick<GameState, 'bill' | 'world'>): Light | undefined {
  const hour = bill?.hour ?? 'day';
  if (hour === 'day') return;
  return LIGHTS[hour === 'midnight' && NO_NIGHT.has(world) ? 'dusk' : hour];
}
