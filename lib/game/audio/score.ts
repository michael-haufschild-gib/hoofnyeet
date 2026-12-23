import type { WorldId } from '../content';
import { CHARTS } from './charts';
import { playMeasures, type Score } from './house/notation';
import { roadAccent } from './orchestra/accents';
import { rimshot } from './orchestra/percussion';
import { leadNote } from './orchestra/solo';

export { allocateScore, type Score } from './house/notation';
export { SCORE_SECONDS } from './conductor';

const guests = { charts: CHARTS, roadAccent, rimshot, leadNote };

/** Complete instrument bank for a fourth-circuit booking or an offline
 * audition of any course. The first three tours only need the house band. */
export function writeScore(world: WorldId, parts: Score<Float32Array>) {
  return playMeasures(world, parts, guests);
}
