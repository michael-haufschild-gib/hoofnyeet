import type { GameState } from '@/lib/game/simulation';

/** Only a real crossing earns the target, even in the last five centimetres. */
export function distanceLabel(metres: number, target = 0) {
  const label = metres.toFixed(1);
  return metres < target && Number(label) >= target ? '<' + target : label;
}

/** The longest measured extension beyond touchdown, including every rebound. */
export function afterLandingMetres(game: GameState) {
  return Math.max(0, game.distance - (game.flightDistance ?? game.distance));
}
