import type { Recording } from './model';
import { recordClip, type ClipOptions } from '../sharing/clip';
export { incidentCard } from '../sharing/scorecard';

/** Start during the tap. Capture uses the browser clock shared by animation frames. */
export function exportClip(recording: Recording, options: ClipOptions) {
  return recordClip(recording, options, () => performance.now());
}
