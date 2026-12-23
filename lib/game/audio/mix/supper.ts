import type { GameEvent } from '../../game-state';

// A second pop at 660 ms on the squish print sounds like a tiny gulp.
// Cut in at the preceding hollow and leave the second inhale 110 ms later
// in the clear. Keep the two teeth clicks, then the full answering burp.
const accent = { priority: 2, gap: 0, solo: true };
const gulp = {
  ...accent,
  skip: 0.643,
  pitch: 1.13,
  seconds: 0.105,
  level: 1.38,
};
const bite = { ...accent, pitch: 1.07, seconds: 0.206, level: 1.58 };
const burp = { ...accent, pitch: 1, level: 1.15, priority: 3 };

/** Three optional accents published by the rolling singer. Leave the
 * vault, physical collisions, player moves and v10 shoe answer alone. */
export function supperTake(e?: GameEvent) {
  if (e?.kind !== 'crunch' || !e.foley || e.storm) return;
  if (e.sound === 'squish') return gulp;
  if (e.sound === 'teethchomp') return bite;
  if (e.sound !== 'giblet-burp' || e.id?.endsWith('-giblet')) return;
  return burp;
}
