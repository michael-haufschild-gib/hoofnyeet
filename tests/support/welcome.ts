import type { WorldId } from '../../lib/game/content';
import { partyAt } from '../../lib/game/mayhem/party/cast';
import { venuePictures } from '../../lib/game/renderer/visitors';

/** One drawing from every sheet that dresses a course: the welcoming committee
 * and the ground it stands on. */
export function welcomeArt(id: WorldId) {
  const sheets = ['ground-' + id, ...partyAt(id).sheets];
  const paths = new Set(sheets.map((sheet) => '/arcade/' + sheet + '.webp'));
  return venuePictures(id)
    .filter((picture) => paths.has(picture.path))
    .map((picture) => picture.key);
}
