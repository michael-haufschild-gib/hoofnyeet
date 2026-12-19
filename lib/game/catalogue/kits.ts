import type { WorldId } from '../content';

/** Row-major cells in a course's local atlas. The guest rides with five
 * regulars, so other courses’ artwork never has to load. */
export const KITS = {
  reef: {
    boss: 'lobster',
    prop: 'pearl',
    guest: 'siren',
    cargo: 'stopper',
    stage: 'drain',
    bonus: 'plunger',
  },
  feast: {
    boss: 'turkey',
    prop: 'pudding',
    guest: 'gravy',
    cargo: 'butter',
    stage: 'cloche',
    bonus: 'cranberry',
  },
  jurassic: {
    boss: 'boar',
    prop: 'fossil',
    guest: 'hamlet',
    cargo: 'truffle',
    stage: 'volcano',
    bonus: 'eggling',
  },
  opera: {
    boss: 'diva',
    prop: 'bell',
    guest: 'vibrato',
    cargo: 'rose',
    stage: 'chandelier',
    bonus: 'mask',
  },
  gut: {
    boss: 'appendix',
    prop: 'germ',
    guest: 'friar',
    cargo: 'pill',
    stage: 'font',
    bonus: 'onion',
  },
  clock: {
    boss: 'cuckoo',
    prop: 'cog',
    guest: 'snooze',
    cargo: 'alarm',
    stage: 'nest',
    bonus: 'pendulum',
  },
  glue: {
    boss: 'clag',
    prop: 'flytrap',
    guest: 'gecko',
    cargo: 'squeezer',
    stage: 'vat',
    bonus: 'brush',
  },
  chapel: {
    boss: 'widow',
    prop: 'band',
    guest: 'bear',
    cargo: 'tiers',
    stage: 'coffin',
    bonus: 'wilt',
  },
  vault: {
    boss: 'dracula',
    prop: 'bloodbag',
    guest: 'leech',
    cargo: 'aorta',
    stage: 'safe',
    bonus: 'bullion',
  },
  radio: {
    boss: 'deejay',
    prop: 'record',
    guest: 'macaw',
    cargo: 'mic',
    stage: 'woofer',
    bonus: 'skull',
  },
  hatchery: {
    boss: 'bigfoot',
    prop: 'bootegg',
    guest: 'sock',
    cargo: 'spur',
    stage: 'brooder',
    bonus: 'yolk',
  },
  uranus: {
    boss: 'beetle',
    prop: 'turd',
    guest: 'tissue',
    cargo: 'corn',
    stage: 'vortex',
    bonus: 'meteor',
  },
} as const;

/** Cut order in fans.png. Each visitor can cheer at more than one venue. */
export const TRACKSIDE_FANS = [
  'cow',
  'gummy',
  'seal',
  'clerk',
  'mouse',
  'guard',
] as const;

/** Courses with their own six-cell atlas. */
export type KitWorld = keyof typeof KITS;
/** Local passenger on a course with its own atlas. */
export type KitGuest = (typeof KITS)[KitWorld]['guest'];
/** Luggage thrown into the wreck by a local passenger. */
export type KitCargo = (typeof KITS)[KitWorld]['cargo'];

/** Narrows a course to one that supplies its own actors. */
export function isKitWorld(world: WorldId): world is KitWorld {
  return Object.prototype.hasOwnProperty.call(KITS, world);
}

/** Original courses have no six-cell guest kit. */
export function kitFor(world: WorldId) {
  return isKitWorld(world) ? KITS[world] : undefined;
}
