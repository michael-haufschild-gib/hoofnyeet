import { RHYTHM, reboundAt, type CrashShow } from '../crash-show';
import { ESCALATION_AT } from '../escalation';
import { RINGS, ringAt } from './banking';

/** Archive films play the original 14 s routine. For a six-ring show, land
 * the last stage cue on the final gold star and align each full bar before
 * it. The prologue runs at its own rate so frame zero stays frame zero. */
const finale = reboundAt(RHYTHM.count - 1);
const last = ringAt(RINGS.interval - 1);
const rate = RINGS.gap / RHYTHM.gap;
const entrance = last - (finale - ESCALATION_AT) * rate;

/** Older six-sweep recordings used a compressed version of the scenery. */
export function shortCut(show?: CrashShow) {
  return !!show?.bank && !show.bank.encore;
}

/** Schedule a stage direction in actual crash seconds. */
export function cueAt(mark: number, quick: boolean) {
  if (!quick) return mark;
  return mark < ESCALATION_AT
    ? (mark * entrance) / ESCALATION_AT
    : last + (mark - finale) * rate;
}

/** Only scenery follows score time. Collisions, inputs, rail contacts,
 * audio, wounds, and recorded body poses always keep their actual time. */
export function sceneTime(time: number, quick: boolean) {
  if (!quick) return time;
  return time < entrance
    ? (time * ESCALATION_AT) / entrance
    : finale + (time - last) / rate;
}

/** A travelling prop has a recorded start time in real seconds. */
export function sceneAge(age: number, quick: boolean) {
  return quick ? age / rate : age;
}
