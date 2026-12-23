import type { WorldId } from '../../lib/game/content';
import { shoe } from '../../lib/game/renderer/visitors';

/** Boots only one course owns. In winter Santa lends his to the others. */
export function ownBoots(...worlds: WorldId[]) {
  return worlds
    .map((id) => 'stomp-' + id)
    .filter((key, i) => {
      const world = worlds[i];
      return !!world && shoe(world) === `/arcade/${key}.webp`;
    });
}
