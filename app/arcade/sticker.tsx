import type { CrewId } from '@/lib/game/catalogue/crew';
import type frames from '@/lib/game/art/crew-frames.json';

/** Cells are shared between the scene and menu to reuse the decoded sheets. */
export type Friend = keyof typeof frames;

/** The nine spots in the small menu illustration sheet. */
export type StickerName =
  | 'trophy'
  | 'flags'
  | 'hen'
  | 'calendar'
  | 'map'
  | 'hat'
  | 'rocket'
  | 'carrot'
  | 'shoe';

/** Decorative spot illustration. The containing button owns its accessible name. */
export function Sticker({ name }: { name: StickerName }) {
  return <i className={`sticker sticker-${name}`} aria-hidden="true" />;
}

/** A regular or the selected world's guest, using the in-flight atlas. */
export function FriendArt({ id }: { id: CrewId }) {
  return <i className={`crew-sticker crew-${id}`} aria-hidden="true" />;
}
