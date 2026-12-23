/** Artwork in row order. Each cell includes a four-pixel clear gutter. */
export const CELL = 168;
/** Source grids, in packing order. */
export const FOLIOS = [
  'gush',
  'chums',
  'seconds',
  'thirds',
  'bites',
  'sips',
] as const;
/** First-flight actors in the order of the six opening injuries. */
export const BITERS = [
  'rattle',
  'borer',
  'mincer',
  'slurp',
  'gulp',
  'undo',
] as const;
/** Each spectator has a windup, catch and payoff. */
export const USHERS = [
  'bowl',
  'quack',
  'bandit',
  'chef',
  'cone',
  'goldfish',
  'granny',
  'sheriff',
  'cow',
] as const;
const paint = [
  'artery',
  'jamPrint',
  'jetCrown',
  'knot',
  'gutLoop',
  'optic',
  'drumstick',
  'harp',
  'shreds',
] as const;
const ink = [
  ...paint,
  ...[...USHERS, ...BITERS].flatMap((name) => [
    name + '-0',
    name + '-1',
    name + '-2',
  ]),
];

/** Atlas rectangles for all six pages. */
export function frames() {
  return Object.fromEntries(
    ink.map((name, i) => [
      name,
      {
        left: ((i % 3) + Math.floor(i / 18) * 3) * CELL,
        top: Math.floor((i % 18) / 3) * CELL,
        width: CELL,
        height: CELL,
      },
    ]),
  );
}
