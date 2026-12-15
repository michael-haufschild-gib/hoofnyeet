import { ringAt, RINGS } from './banking';
import type { CrashFrame } from '../wreck';
import { nextRebound, RHYTHM, type Duet } from '../crash-show';
import { ESCALATION_AT, ESCALATION_BEATS } from '../escalation';

/** The second call goes up a minor third. Advance its count-in by less
 * because the entire recorded syllable speeds up with the pitch. */
export function ariaRate(take?: number) {
  return take === 2 ? 1.2 : 1;
}

function phrase(name: 'first' | 'second', take: number, at: number) {
  const start = at - 0.545 / ariaRate(take);
  return { name, take, at, start, green: at - 0.22, end: at + 0.27 };
}

/** The high notes fall in the rests between the regular left-pad rebounds. */
export const ARIA = [
  phrase('first', 1, ESCALATION_AT + ESCALATION_BEATS[2]),
  phrase('second', 2, ESCALATION_AT + ESCALATION_BEATS[3]),
] as const;

// The recorded bounce supplies the reply. Both recordings use the same
// sung lead-in even though the old film has a shorter backing track.
function echo(count: number) {
  return [
    phrase('first', 1, ringAt(count - 3)),
    phrase('second', 2, ringAt(count - 2)),
  ] as const;
}

const shortEcho = echo(RINGS.interval);
const fullEcho = echo(RINGS.count);

/** Call and answer times in real crash seconds for this programme. */
export function score(quick: boolean, compressed = false) {
  if (!quick) return ARIA;
  return compressed ? shortEcho : fullEcho;
}

/** One right-pad reply per call. A premature honk consumes this note only. */
export function ariaWindow(duet: Duet | undefined, time: number) {
  if (!duet) return;
  for (const note of ARIA) {
    if (time < note.start || time > note.end || duet[note.name]) continue;
    return { note, open: time >= note.green };
  }
  return undefined;
}

/** Two on-pitch replies arm the last rebound. */
export function looseDentures(duet: Duet) {
  return !!duet.first?.hit && !!duet.second?.hit && !duet.bite;
}

/** The final reward is green exactly when a press would dislodge the teeth. */
export function biteCue(
  w: CrashFrame,
  beat = w.show && nextRebound(w.show, w.time),
) {
  if (
    w.show?.bank ||
    !w.show?.duet ||
    !looseDentures(w.show.duet) ||
    beat?.index !== RHYTHM.count - 1
  )
    return;
  if (w.kicks) return 'kick';
  return beat.open && beat.ready ? 'now' : 'wait';
}
