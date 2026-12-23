import { phrasing, PROGRAMMES, type Soloist } from '../../acts/soloists';
import { soloCue } from '../../catalogue/encores/chorus';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import { envelope } from '../riot/singers';

/** The drawings leave room for collars and horns around the face. */
export const GROW = 1.2;

/** Centre of the wide open mouth, in shares of the longest side. */
const MOUTHS = {
  tenor: { x: 0, y: 0 },
  cow: { x: 0, y: 0.09 },
  president: { x: 0.01, y: -0.01 },
  baby: { x: 0, y: 0.06 },
  trout: { x: 0, y: 0.01 },
  goat: { x: 0, y: 0.07 },
};

/** Loudness of the recorded line at this solver second. */
export function belt(id: Soloist, rise: number, time: number) {
  const second = time - soloCue(rise, id, 2);
  const line = second < 0 ? 1 : 2;
  const age = line === 2 ? second : time - soloCue(rise, id, 1);
  if (age < 0) return 0;
  return envelope(phrasing(id, line).mouth, age / ROLLOUT_RATE);
}

/** Where a guest flies in and comes out again. */
export function mouthOf(id: Soloist) {
  const { x, y } = MOUTHS[PROGRAMMES[id].face];
  return { x: x * GROW, y: y * GROW };
}
