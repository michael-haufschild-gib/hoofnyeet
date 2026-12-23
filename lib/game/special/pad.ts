import type { GameState } from '../game-state';
import { enabled, fresh, nextMove } from './moves';
import type { Stage } from './receipt';
import { names } from './names';

function zone(s: GameState): Stage | undefined {
  if (
    s.phase === 'runup' ||
    s.phase === 'countdown' ||
    (s.phase === 'approach' && s.launchSpan !== undefined) ||
    s.phase === 'compression'
  )
    return 'spring';
  if (s.phase === 'flight') return 'air';
  if (s.phase === 'landing' && !s.wreck?.settled && !s.wreck?.show?.stomp)
    return 'ground';
  return;
}

/** Find the stage that can accept a middle press in this version of the game. */
export function stageFor(s: GameState) {
  return enabled(s) ? zone(s) : undefined;
}

const labels = { spring: 'YEET', air: 'STUNT', ground: 'SPLAT' } as const;

/** Keep one short verb in place for the entire phase. */
export function specialPad(s: GameState) {
  const stage = stageFor(s);
  if (!stage) return;
  const trick = fresh(s, stage);
  const move = nextMove(s, trick);
  return {
    label: labels[stage],
    name: names[move] ?? labels[stage],
    move,
    use: trick.use,
  };
}
