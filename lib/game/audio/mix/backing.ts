import { isKitWorld, type KitWorld } from '../../catalogue/kits';
import { worldById, type WorldId } from '../../content';

/**
 * Bundled recordings for the menu, original courses and three boss acts.
 * The local bands play from their scores and share these recordings
 * only as a fallback when a device cannot allocate the mono loops.
 */
export const MUSIC_AUDIO = [
  'main',
  'farm',
  'candy',
  'carnival',
  'office',
  'moon',
  'afterlife',
  'boss-act1',
  'boss-act2',
  'boss-act3',
] as const;
type Track = (typeof MUSIC_AUDIO)[number];

const understudy = {
  reef: 'afterlife',
  feast: 'farm',
  jurassic: 'office',
  opera: 'carnival',
  gut: 'moon',
  clock: 'candy',
  glue: 'farm',
  chapel: 'afterlife',
  vault: 'office',
  radio: 'carnival',
  hatchery: 'candy',
  uranus: 'moon',
  morgue: 'afterlife',
  flume: 'farm',
  aviary: 'carnival',
  crypt: 'office',
  noon: 'candy',
  nebula: 'moon',
} as const satisfies Record<KitWorld, (typeof MUSIC_AUDIO)[number]>;

/** Fixed backing track when a course's band is unavailable. */
export function courseTrack(world: WorldId, boss: boolean): Track {
  if (!boss) return isKitWorld(world) ? understudy[world] : world;
  const act = worldById(world).act;
  if (act === 0) return 'boss-act1';
  if (act === 1) return 'boss-act2';
  return 'boss-act3';
}
