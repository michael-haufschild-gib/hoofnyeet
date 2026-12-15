import {
  RHYTHM,
  callDelay,
  nextRebound,
  reboundAt,
  type CrashShow,
  type Delivery,
  type Polka,
} from '../crash-show';
import type { CrewId } from '../crew';
import type { CrashFrame } from '../wreck';

// Four pairs leave the other three rebounds clear for the soprano.
const BARS = 4;
const CALL_WINDOW = 0.62;

/** Seconds the pair stay hooked before the spring lets fly. */
export const SWING = 0.76;

/** Each consecutive partner adds another 300 to this step's havoc. */
export function polkaPoints(chain: number) {
  return 300 * chain;
}

const leaders = new Set<CrewId>([
  'porkchop',
  'honcho',
  'moonique',
  'gravy',
  'vibrato',
  'friar',
]);

function leads(friend: CrewId) {
  return leaders.has(friend);
}

function led(call: Delivery | undefined, index: number) {
  return (
    call && leads(call.friend) && call.at >= reboundAt(index) - CALL_WINDOW
  );
}

function perfect(show: CrashShow) {
  const tap = show.lastTap;
  if (
    tap?.grade === 'perfect' &&
    tap.index < BARS &&
    show.polka?.index !== tap.index
  )
    return tap;
  return undefined;
}

function follows(show: CrashShow, call: CrewId, time: number) {
  const tap = perfect(show);
  return tap && !leads(call) && time >= tap.at && time - tap.at <= CALL_WINDOW;
}

/** Judge the two real input receipts, preserving order even on a shared tick. */
export function polkaStep(
  show: CrashShow,
  finish: 'call' | 'bounce',
  leadId: number,
): Polka | undefined {
  const { polka, lastCall: call } = show;
  const tap = perfect(show);
  if (polka === undefined || show.volunteers || !call || !tap) return;
  const paired = show.bank
    ? finish === 'call' && call.at === tap.at
    : finish === 'bounce'
      ? call.at <= tap.at && led(call, tap.index)
      : follows(show, call.friend, call.at);
  if (!paired) return;
  return {
    at: Math.max(tap.at, call.at),
    index: tap.index,
    chain: polka && polka.index + 1 === tap.index ? polka.chain + 1 : 1,
    bodyId: call.bodyId,
    friend: call.friend,
    leadId,
  };
}

interface Cue {
  move: 'bounce' | 'call';
  step: 1 | 2;
  now: boolean;
}

function nextStep(
  show: CrashShow,
  time: number,
  delay: number,
): Cue | undefined {
  const beat = nextRebound(show, time);
  if (!beat || beat.index >= BARS || beat.earlyCount >= 2) return;
  const left = beat.until + RHYTHM.perfect;
  if (left < 0 || (beat.index > 0 && beat.until > 1.32)) return;
  const now = beat.perfect && beat.ready;
  if (led(show.lastCall, beat.index)) return { move: 'bounce', step: 2, now };
  const friend = show.waiting[0]?.friend;
  if (!friend) return;
  return firstStep(friend, beat.until, delay, now);
}

function firstStep(
  friend: CrewId,
  until: number,
  delay: number,
  now: boolean,
): Cue | undefined {
  const left = until + RHYTHM.perfect;
  if (!leads(friend) && delay <= left + CALL_WINDOW)
    return { move: 'bounce', step: 1, now };
  if (delay <= left)
    return { move: 'call', step: 1, now: !delay && until <= CALL_WINDOW };
  return;
}

/** Both pads and the field share this forecast, including the call cooldown. */
export function polkaCue({
  show,
  kicks,
  abilityReady,
  abilityAge,
  time,
}: CrashFrame): Cue | undefined {
  if (
    show?.bank ||
    show?.polka === undefined ||
    show.volunteers ||
    kicks ||
    abilityReady
  )
    return;
  const delay = callDelay(show, time, abilityAge);
  if (show.polka && delay && time - show.polka.at < 0.54) return;
  const friend = show.waiting[0]?.friend;
  if (friend && follows(show, friend, time + delay))
    return { move: 'call', step: 2, now: !delay };
  return nextStep(show, time, delay);
}
