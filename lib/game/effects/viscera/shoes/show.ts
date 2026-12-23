import type { Foot } from '../../../catalogue/shoes/footwear';
import type { FootAct } from './act';
import { lastShoes } from './afterparty';
import { danceShoes } from './dance';
import { unrulyToes } from './digits';
import { guestShoes } from './guests';
import { stickySoles } from './sticky';
import { workShoes } from './work';

/** Each player samples the same clock as the weighted foot, with no timers. */
export const gags: Record<Foot, (act: FootAct) => void> = {
  ...workShoes,
  ...unrulyToes,
  ...stickySoles,
  ...danceShoes,
  ...lastShoes,
  ...guestShoes,
};
