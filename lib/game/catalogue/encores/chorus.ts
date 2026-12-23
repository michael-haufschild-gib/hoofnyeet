import { STORM } from '../../acts/deluge';
import { phrasing, type Line, type Soloist } from '../../acts/soloists';
import { score, ariaRate } from './aria';
import { ROLLOUT_RATE } from './link';

/** Full-length performances still hit the two exact pitches at 10.3 and
 * 11.6. A coasting wreck can bring in the singer on the last slow bounce,
 * after the third guest has been pulped. The downbeat is recorded once. */
export const RISE = 8.56;
/** Earliest entrance after the third act when the wreck is already slowing. */
export const LAST_BOUNCE = STORM.start + 2 * STORM.gap + STORM.hit + 0.58;
/** Both vowels of the recorded part. */
export const calls = score(true);

/** Downbeat in solver seconds for a live vocal. */
export function highNote(rise: number, take: number) {
  const first = rise < RISE ? rise + 1.23 : calls[0].at;
  return take === 1 ? first : first + (calls[1].at - calls[0].at);
}

/** Beats after the second high note. The original attacker eats the
 * pilot, swells up, then loses the pilot and the stolen mouthful. */
export const dessert = { catch: 1.03, burst: 2.19 };

/** Voice recordings keep their real length on the faster rolling clock. */
export function ariaInhale(rise: number, take: number) {
  return highNote(rise, take) - (0.545 * ROLLOUT_RATE) / ariaRate(take);
}

/** Solver second at which a guest is in the mouth and nothing gets out. */
export function mouthful(rise: number) {
  return { shut: highNote(rise, 1) + 0.4, open: highNote(rise, 2) - 0.16 };
}

/** The first line breaks off at the swallow, the second follows the cough. */
export function soloCue(rise: number, id: Soloist, line: Line) {
  const { shut, open } = mouthful(rise);
  if (line === 2) return open + 0.26;
  const { swallow = 0 } = phrasing(id, 1);
  return Math.max(rise, shut - swallow * ROLLOUT_RATE);
}

/** Elapsed audio time in seconds since the first breath. */
export function phraseAge(
  time: number,
  rise: number | undefined,
  note: (typeof calls)[number],
) {
  if (rise === undefined) return time - note.start;
  return (time - ariaInhale(rise, note.take)) / ROLLOUT_RATE;
}
