import type { WorldId } from '../content';
import { isKitWorld, type KitWorld } from './kits';

/** The extra course's flight challenge pays a fixed amount of havoc
 * alongside whatever real contacts the resulting stunt makes. */
export const SPECIALS = {
  reef: { name: 'Royal flush', points: 300 },
  feast: { name: 'Table for two', points: 300 },
  jurassic: { name: 'Triple bacon', points: 350 },
  opera: { name: 'Standing ovation', points: 400 },
  gut: { name: 'Holy purge', points: 400 },
  clock: { name: 'Wakey wakey', points: 500 },
} as const satisfies Record<KitWorld, { name: string; points: number }>;

/** Only recordings of a successful stunt carry the prize. */
export function specialName(world: WorldId) {
  return isKitWorld(world) ? SPECIALS[world].name : 'Bonus';
}
