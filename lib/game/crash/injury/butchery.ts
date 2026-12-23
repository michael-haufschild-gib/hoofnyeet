import type { Wipeout } from './catalogue';

// Pair the cutaway with the face already booked for this performance.
// Audio, the rig and a replay seek can all find it without a random draw.
const cuts: Record<Wipeout, number> = {
  pilot: 0,
  dice: 0,
  ghost: 0,
  peeper: 1,
  tongue: 1,
  twins: 1,
  links: 2,
  roast: 2,
  squeeze: 2,
  bloom: 3,
  allergy: 3,
  burger: 4,
  chomper: 4,
  escape: 5,
  pinata: 5,
};

/** Index shared by the opening cut, organ and sound. The classic skull gets the rib cage. */
export function ruptureKind(wipeout?: Wipeout) {
  return wipeout ? cuts[wipeout] : 0;
}
