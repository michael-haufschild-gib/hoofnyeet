import type { WorldId } from '../content';

/** Distances along the flight measured from the centre of the trampoline. */
export const ROADSIDE = { first: 1180, contact: -40, spacing: 3000 } as const;

/** One local recording at the first ricochet. Leave the later passes
 * free for the crew, the jetstream and last-second move cues. */
export const RIVAL_SOUNDS = {
  farm: 'bent-axle',
  candy: 'jaw-snap',
  carnival: 'key-crash',
  office: 'ban-hammer',
  moon: 'udder-zap',
  afterlife: 'sickle',
  reef: 'royal-flush',
  feast: 'gobble-shot',
  jurassic: 'porcelain-smile',
  opera: 'bleat-diva',
  gut: 'holy-shit',
  clock: 'bell-hammer',
  glue: 'pull-out',
  chapel: 'pan-seared',
  vault: 'bone-kebab',
  radio: 'dead-air',
  hatchery: 'last-crack',
  uranus: 'air-biscuit',
  morgue: 'thaw',
  flume: 'sunny-side',
  aviary: 'peck-it',
  crypt: 'ribs-rise',
  noon: 'tumbleweed',
  nebula: 'omelette',
} as const satisfies Record<WorldId, string>;
