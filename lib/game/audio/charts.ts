import type { WorldId } from '../content';
import { houseCharts, type Chart } from './house/songbook';
import { roadCharts } from './orchestra/road-charts';

export { pitch, stepTime, type Chart } from './house/songbook';

/** Complete songbook. The first three circuits also play independently
 * of the fourth circuit's charts, percussion and sampled soloists. */
export const CHARTS: Record<WorldId, Chart> = { ...houseCharts, ...roadCharts };
