import { WORLDS, type WorldId } from '../../content';
import type { GameState } from '../../game-state';
import { isWildFoot, WILD_FEET, type WildFoot } from './footwear';
import { supportedStomp } from '../wreck';

/** Visited courses and the immediately preceding surprise, if any. */
export interface ShoeHistory {
  home: WorldId[];
  last?: WildFoot;
}

/** The saved list is bounded by the actual roster. An old or damaged save
 * starts each unknown venue at its local shoe, including on a retry. */
export function readShoes(value: unknown): ShoeHistory {
  if (
    !value ||
    typeof value !== 'object' ||
    !('home' in value) ||
    !Array.isArray(value.home)
  )
    return { home: [] };
  const names = new Set<unknown>(value.home);
  const home = WORLDS.map(({ id }) => id).filter((id) => names.has(id));
  return 'last' in value && isWildFoot(value.last)
    ? { home, last: value.last }
    : { home };
}

/** Independent of the course RNG. Each eligible ticket has one chance
 * in eight. No draw on a boss booking or immediately after a guest. */
export function drawShoe(
  history: ShoeHistory,
  state: GameState,
  attempt: number,
) {
  if (
    (state.contentVersion ?? 0) < 11 ||
    state.bill?.boot ||
    state.boss ||
    history.last ||
    !history.home.includes(state.world)
  )
    return;
  let draw = state.seed ^ Math.imul(attempt, 0x9e3779b9);
  for (const c of state.world)
    draw = Math.imul(draw ^ c.charCodeAt(0), 0x01000193);
  draw = Math.imul(draw ^ (draw >>> 16), 0x45d9f3b);
  draw = (draw ^ (draw >>> 16)) >>> 0;
  if ((draw & 7) !== 0) return;
  return WILD_FEET[(draw >>> 3) % WILD_FEET.length];
}

/** Consume the visit at settlement only. Back, failed launches and a
 * replay cannot burn a home premiere or spend the no-repeat turn. */
export function markShoe(before: ShoeHistory, s: GameState): ShoeHistory {
  if (
    (s.contentVersion ?? 0) < 11 ||
    s.failed ||
    s.jumpMiss ||
    !s.wreck ||
    !supportedStomp(s.wreck)
  )
    return before;
  if (s.wildFoot) return { home: before.home, last: s.wildFoot };
  return {
    home: before.home.includes(s.world)
      ? before.home
      : [...before.home, s.world],
  };
}
