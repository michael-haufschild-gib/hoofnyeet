// Run six little accidents on one continuous rail. Both audio and stage
// can land directly in any act from just the seed and the film clock.
const gallery = [
  ['keys', 'sheep', 'piano'],
  ['chop', 'honk', 'splat'],
  ['teeth', 'monster-belch', 'teethchomp'],
  ['parade', 'goose', 'stamp'],
  ['pulse', 'organ-windup', 'blood-bag'],
  ['haunt', 'ghost', 'boneclatter'],
  ['brawl', 'ufo', 'metalcrash'],
  ['optic', 'tissue-stretch', 'bone-pop'],
  ['wool', 'sheep', 'squish'],
  ['pastry', 'crowd', 'wet-baler'],
  ['orchestra', 'piano', 'rib-xylophone'],
] as const;

/** One half-open stage interval. The last volley slides away before the shoe. */
export const STORM = { start: 0.84, gap: 2.06, count: 6, hit: 0.87 } as const;

/** Use a prime-sized gallery and a nonzero stride, so every press sheet
 * has six different jokes in one of 110 orders. */
export function actAt(seed: number, index: number) {
  const mixed = Math.imul(seed ^ (seed >>> 13), 0x85ebca6b) >>> 0;
  const stride = 1 + ((mixed >>> 10) % (gallery.length - 1));
  const slot = (mixed + index * stride) % gallery.length;
  return gallery[slot] ?? gallery[0];
}

/** The new physical stage shares a bill with at most three guest inserts.
 * Each pair of slots gets one chance. Older recordings booked all six. */
export function paradeSlot(seed: number, index: number, version = 0) {
  if (version < 9) return true;
  const pair = Math.floor(index / 2);
  const flags =
    Math.imul((seed ^ (seed >>> 13)) + 0x7d8125 + pair * 53417, 0x45d9f3b) >>>
    22;
  return flags % 2 === index % 2 && flags > 211;
}

/** All the prop motion and sound share one crash-clock epoch. */
export function stormTime(elapsed: number) {
  const time = elapsed - STORM.start;
  if (time < 0 || time >= STORM.gap * STORM.count) return;
  const index = Math.floor(time / STORM.gap);
  return { index, age: time - index * STORM.gap };
}
