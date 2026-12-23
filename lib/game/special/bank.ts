import type { WorldId } from '../content';
import { home } from './moves';
import { names } from './names';

/** Each performance owns one mastered file, including a distinct attack.
 * Sound events record this name, so a playback does not need its world. */
export function voice(move: number) {
  if (move < 10) return `special-0${move}` as const;
  return `special-${move}` as const;
}

/** Audio keys in the same order as the authored moves. */
export const voices = names.slice(1).map((_, index) => voice(index + 1));
const encores = voices.slice(54, 60);

/** Only nine out of the 78 performances can play in any one round. */
export function actsFor(world: WorldId) {
  const start = home(world, 'spring') - 1;
  return [...voices.slice(start, start + 3), ...encores];
}
