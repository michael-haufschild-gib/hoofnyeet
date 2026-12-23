import type { WorldId } from '../../content';

/** Stable ids, also used as the names of the five optional prints. */
export const WILD_FEET = [
  'pigeon',
  'zombie',
  'flakes',
  'director',
  'executive',
] as const;
/** A guest who can take over a venue for a single recorded incident. */
export type WildFoot = (typeof WILD_FEET)[number];
/** A world selects its home rig unless a guest was booked. */
export type Foot = WorldId | WildFoot;

/** Restrict untrusted saves and recordings to known asset paths. */
export function isWildFoot(value: unknown): value is WildFoot {
  return WILD_FEET.some((id) => id === value);
}

const clomp = 'sole-heel';
const crack = 'sole-crack';
const peel = 'sole-suck';
const tug = 'sole-twang';
const clack = 'sole-snap';

// One footfall, then one short response. Long sounds such as the mud
// suction start on the lift, brief ones line up with a prop or a toe.
const steps = {
  farm: [clomp, peel, 0.15],
  candy: [clomp, peel, 0.32],
  carnival: [clomp, 'sole-honk', 0.12],
  office: [clomp, clack, 0.47],
  moon: [clomp, 'sole-hiss', 0.26],
  afterlife: [crack, tug, 0.34],
  reef: [clomp, tug, 0.27],
  feast: [clomp, peel, 0.18],
  jurassic: [clomp, clack, 0.37],
  opera: [clomp, tug, 0.27],
  gut: [crack, 'sole-fly', 0.29],
  clock: [clomp, clack, 0.62],
  glue: [clomp, tug, 0.5],
  chapel: [clomp, clack, 0.53],
  vault: [clomp, clack, 0.38],
  radio: [clomp, clack, 0.49],
  hatchery: [clomp, clack, 0.34],
  uranus: [clomp, 'sole-fly', 0.22],
  morgue: [crack, clack, 0.38],
  flume: [clomp, peel, 0.18],
  aviary: [clomp, 'sole-honk', 0.33],
  crypt: [crack, tug, 0.32],
  noon: [clomp, clack, 0.41],
  nebula: [clomp, 'sole-hiss', 0.24],
  pigeon: [clomp, clack, 0.39],
  zombie: [crack, tug, 0.28],
  flakes: [clomp, clack, 0.25],
  director: [clomp, clack, 0.61],
  executive: [clomp, 'sole-boo', 0.2],
} as const;

/** Unique recording ids for the deferred footwear audio catalogue. */
export const soles = [
  ...new Set(Object.values(steps).flatMap(([first, last]) => [first, last])),
];

/** A scored wallop can change its sound without changing its impulse. */
export type Footstep = (typeof steps)[Foot][0] | 'silent';

/** One solid attack and one timed response per shoe. */
export function bootSounds(world: WorldId, guest?: WildFoot) {
  const [lead, tail] = steps[guest ?? world];
  return [lead, tail] as const;
}

/** Crash time, independent of capture frequency. */
export function responseAt(world: WorldId, guest?: WildFoot) {
  return steps[guest ?? world][2];
}
