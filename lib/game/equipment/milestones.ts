import { WORLDS } from '../content';
import type { GameState, Hat } from '../game-state';

/** The part of a save that decides about hats. */
interface Wardrobe {
  hats: Hat[];
  discoveries: string[];
}

/** Adds a hat to the collection once. */
export function grantHat({ hats }: Pick<Wardrobe, 'hats'>, hat: Hat) {
  if (!hats.includes(hat)) hats.push(hat);
}

/** Something went wrong on six different courses. */
export function explorationComplete(discoveries: string[]) {
  const seen = new Set(discoveries);
  return (
    WORLDS.filter(({ id, disasters }) =>
      disasters.some((_, index) => seen.has(`${id}:${index}`)),
    ).length >= 6
  );
}

const DISTANCES = [
  [100, 'party'],
  [250, 'crown'],
  [400, 'space'],
] as const;

/** Hats for flying far, for flying well and for having been everywhere. */
export function awardHats(save: Wardrobe, s: GameState) {
  for (const [metres, hat] of DISTANCES)
    if (s.distance >= metres) grantHat(save, hat);
  if (!s.failed && s.style >= 1000) grantHat(save, 'brain');
  const moves = Object.values(s.routine?.counts ?? {});
  if (!s.failed && moves.filter((count) => count > 0).length >= 3)
    grantHat(save, 'disco');
  if (explorationComplete(save.discoveries)) grantHat(save, 'sausage');
}
