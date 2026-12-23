import type { CarnageLog } from '../../crash/log';
import type { RoadBeat } from './road';

/** Emit on the solver's own clock at a crash-local position in pixels.
 * A clean pass receives only the approach and a silent release. */
export function roadSound(
  log: CarnageLog,
  beat: RoadBeat,
  x: number,
  y: number,
) {
  log.emit('road-' + beat, x, y, 1, 0, 'foley');
}
