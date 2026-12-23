import type { Action, GameState } from '../game-state';
import type { WorldId } from '../content';

import type { Stage, TrickState } from './receipt';
const places = {
  farm: 1,
  candy: 4,
  carnival: 7,
  office: 10,
  moon: 13,
  afterlife: 16,
  reef: 19,
  feast: 22,
  jurassic: 25,
  opera: 28,
  gut: 31,
  clock: 34,
  glue: 37,
  chapel: 40,
  vault: 43,
  radio: 46,
  hatchery: 49,
  uranus: 52,
  morgue: 61,
  flume: 64,
  aviary: 67,
  crypt: 70,
  noon: 73,
  nebula: 76,
} satisfies Record<WorldId, number>;

/** The three local acts are consecutive in spring, flight and crash order. */
export function home(world: WorldId, stage: Stage) {
  return places[world] + (stage === 'spring' ? 0 : stage === 'air' ? 1 : 2);
}

/** The last performance can finish across a transition. The new phase
 * always opens with this world's own routine. */
export function fresh(s: GameState, stage: Stage): TrickState {
  const old = s.special;
  if (old?.stage === stage) return old;
  return { stage, cue: old?.cue, use: old?.use ?? 0, seen: 0 };
}

/** Older recordings and missed launches never get a new button. */
export function enabled(s: GameState) {
  return (s.contentVersion ?? 0) >= 11 && !s.failed && !s.jumpMiss;
}

/** Each four-press loop shows the venue gag and all three travelling acts.
 * The outside controls can change the order but are entirely optional. */
export function nextMove(s: GameState, trick: TrickState) {
  const { stage, seen, last, switched } = trick;
  const local = home(s.world, stage);
  if (stage === 'spring' || !seen) return local;
  const start = stage === 'air' ? 55 : 58;
  const pick = switched ? 2 : last === 'secondary' ? 1 : 0;
  for (let i = 0; i < 3; ++i) {
    const slot = (pick + i) % 3;
    if (!(seen & (2 << slot))) return start + slot;
  }
  return local;
}

/** Mark a routine as played. The fourth different act starts a new rotation. */
export function remember(seen: number, move: number) {
  if (move < 55 || move > 60) return 1;
  const played = seen | (2 << ((move - 55) % 3));
  return played === 15 ? 0 : played;
}

/** Ordinary actions steer the current animation and influence the next
 * one. Always record the most recent physical direction. */
export function steerMove(
  s: GameState,
  stage: Stage,
  side: Action,
  at: number,
) {
  if (!enabled(s)) return;
  const old = fresh(s, stage);
  if (old.lastAt === at && old.last === side) return;
  const switched = old.last !== undefined && old.last !== side;
  s.special = { ...old, switched, last: side, lastAt: at };
}
