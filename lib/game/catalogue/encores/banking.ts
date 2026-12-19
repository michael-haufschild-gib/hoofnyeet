import { cool, ringAt, RINGS, strikeZone, type Aim } from './rail';
export { aimAt, ringAt, ringFraction, RINGS, strikeZone } from './rail';

type Grade = 'early' | 'late' | 'good' | 'perfect';

/** The score and time of each burst survive a miss, rewind or export. */
export interface Boost {
  at: number;
  points: number;
  bounces: number;
  perfect: number;
  chain: number;
}

/** A new receipt per decision. Keep the forfeited amount for the loss reveal. */
export interface Bank extends Aim {
  state: 'live' | 'banked' | 'bust';
  /** Earlier clips did not record the four encore sweeps. */
  encore?: true;
  /** Every live bounce is perfect. Older films carry the original timed receipts. */
  untimed?: true;
  pot: number;
  lost?: number;
  paid?: number;
  boosts?: readonly Boost[];
  /** Unspent fuel pays once into the final stomp, with no horizontal dash. */
  shoe?: Boost;
  last?: {
    grade: Grade;
    at: number;
    /** Negative for an early press. */
    delta: number;
    /** How far outside the painted stripe the miss fell, in seconds. */
    error?: number;
    spilled?: number;
    rider?: boolean;
    points: number;
  };
  closedAt?: number;
}

/** Last possible acceptance on the current untimed bounce bank. */
export const CURTAIN = ringAt(RINGS.count - 1) + RINGS.green;

/** Earliest charge. Late bounces also observe the recovery between presses. */
export function chargeAt(index: number) {
  return index ? ringAt(index) - RINGS.approach : 0;
}

// Charges arrive as the show unfolds. Once charged, wait as long as you
// want and catch up with a few quick taps. Nothing spills between presses.
function charged(bank: Bank, time: number) {
  const readyAt = chargeAt(bank.turn);
  const next = Math.max(readyAt, (bank.last?.at ?? -1) + RINGS.recovery);
  const wait = Math.max(0, next - time);
  const ready = wait < 1e-8;
  return {
    index: bank.turn,
    until: wait,
    ready,
    open: ready,
    perfect: ready,
    wait,
    earlyCount: 0,
  };
}

function expired(bank: Bank, time: number) {
  if (bank.untimed) return time > CURTAIN + 1e-8;
  return time > ringAt(bank.turn) + strikeZone(bank).end + 1e-8;
}

/** The simulation, forecast, hit surface and replay use this same judgment. */
export function bankCue(bank: Bank, time: number) {
  if (bank.state !== 'live' || expired(bank, time)) return null;
  if (bank.untimed) return charged(bank, time);
  const { start, end, center, gold } = strikeZone(bank);
  const offset = time - ringAt(bank.turn);
  const until = center - offset;
  return {
    index: bank.turn,
    until,
    ready:
      -offset <= RINGS.approach + 1e-8 &&
      time - (bank.last?.at ?? -1) + 1e-8 >= RINGS.recovery,
    open: offset >= start - 1e-8 && offset <= end + 1e-8,
    perfect: Math.abs(until) <= gold + 1e-8,
    wait: start - offset,
    earlyCount: 0,
  };
}

/** Don't spend a new pot with a second finger on the same press. */
export function canBank(bank: Bank, time: number) {
  return (
    bank.state === 'live' &&
    bank.pot > 0 &&
    time - (bank.last?.at ?? -1) + 1e-8 >= 0.16 &&
    !expired(bank, time)
  );
}

/**
 * Can the remaining charges fit before the last playable solver tick?
 * Work backwards. Each new ring opens more than one recovery apart.
 * A zero count means only a manual spend remains.
 */
export function fitsBank(
  bank: Bank,
  time: number,
  count: number,
  step: number,
) {
  if (!bank.untimed) return true;
  const last = Math.floor(CURTAIN / step);
  if (!count) return canBank(bank, last * step);
  const recovery = Math.ceil(RINGS.recovery / step);
  const start = (last - (count - 1) * recovery) * step;
  return (
    bank.turn + count <= RINGS.count &&
    time <= start + 1e-8 &&
    charged(bank, start).ready
  );
}

function close(bank: Bank, state: 'banked' | 'bust', closedAt: number): Bank {
  return { ...bank, state, closedAt };
}

function miss(bank: Bank, at: number, grade: 'early' | 'late') {
  const { start, end, center } = strikeZone(bank);
  const offset = at - ringAt(bank.turn);
  const error = Math.max(0, start - offset, offset - end);
  const last = {
    at,
    grade,
    delta: offset - center,
    error,
    points: 0,
    spilled: bank.pot,
  };
  const turn = bank.turn + 1;
  // Drop only the unspent fuel. The show, passengers and paid speed survive.
  const next = {
    ...bank,
    turn,
    last,
    chain: 0,
    pot: 0,
    held: undefined,
    lost: (bank.lost ?? 0) + bank.pot,
  };
  return turn === RINGS.count ? close(next, 'bust', at) : next;
}

/** A stranded driver can cash out early. Timed archives keep their window. */
export function checkDeadline(
  bank: Bank,
  time: number,
  show?: Scorecard,
  finish: 'dash' | 'shoe' | 'idle' = 'dash',
) {
  const idle = bank.untimed && finish === 'idle';
  if (bank.state !== 'live' || (!idle && !expired(bank, time))) return bank;
  if (!bank.untimed) return miss(bank, time, 'late');
  const score = show ?? { bounces: bank.turn, perfect: bank.turn, waiting: [] };
  const paid = bank.pot
    ? boost(bank, time, score, finish === 'dash' ? 'dash' : 'shoe')
    : bank;
  return close(paid, paid.paid ? 'banked' : 'bust', time);
}

interface Scorecard {
  bounces: number;
  perfect: number;
  waiting: readonly unknown[];
}

/** Every extra hit held in reserve raises the next stake. */
function ringPrize(chain: number, show: Scorecard, perfect: boolean) {
  return chain * (show.waiting.length ? 750 : 500) * (perfect ? 2 : 1);
}

function boost(
  bank: Bank,
  at: number,
  show: Scorecard,
  source: 'dash' | 'bounce' | 'shoe' = 'dash',
): Bank {
  const auto = source === 'bounce';
  const receipt = {
    at,
    points: bank.pot,
    chain: bank.chain ?? 0,
    bounces: show.bounces + Number(auto),
    perfect: show.perfect + Number(auto && bank.last?.grade === 'perfect'),
  };
  const transfer =
    source === 'shoe'
      ? { shoe: receipt }
      : { boosts: [...(bank.boosts ?? []), receipt] };
  return {
    ...bank,
    pot: 0,
    chain: 0,
    held: auto || bank.untimed ? undefined : cool(bank, at),
    paid: (bank.paid ?? 0) + receipt.points,
    ...transfer,
  };
}

/** Seconds from a live power press to peak propulsion and cheek stretch. */
export const THRUST_RISE = 0.286;

const EXTRA_BURN = 0.43;

/** A saved six-hit run can spend the whole pile in a single last burst. */
export function boostSpan(points: number) {
  return 0.67 + EXTRA_BURN * boostPower(points);
}

/** Spending often sustains travel. Saving wins top speed and points. */
export function boostPower(points: number) {
  return Math.min(1, Math.sqrt(points / 27000));
}

/** Looking up the most recent burst must work on older phones. */
export function lastBoost(bank: Bank) {
  const boosts = bank.boosts;
  return boosts?.[boosts.length - 1];
}

/**
 * Follow the longest flame while keeping the latest receipt for the score.
 * Payments two apart span a full sweep, longer than the maximum difference
 * in burn times. Archived six-sweep films used only the latest receipt.
 */
export function burningBoost(bank: Bank) {
  const current = lastBoost(bank);
  const list = bank.boosts;
  if (!bank.encore || !current || !list || list.length < 2) return current;
  const previous = list[list.length - 2];
  if (!previous || current.at - previous.at >= EXTRA_BURN) return current;
  return previous.at + boostSpan(previous.points) >
    current.at + boostSpan(current.points)
    ? previous
    : current;
}

/** On the interval and the final bounce, all stacked fuel fires at once. */
export function bounceFires(bank: Bank) {
  const next = bank.turn + 1;
  return next === RINGS.interval || next === RINGS.count;
}

/** An action either changes the receipt once or returns the original reference. */
export function wager(
  bank: Bank,
  time: number,
  action: 'primary' | 'secondary',
  show: Scorecard,
): Bank {
  if (action === 'secondary')
    return canBank(bank, time) ? boost(bank, time, show) : bank;
  const cue = bankCue(bank, time);
  if (!cue?.ready) return bank;
  if (!cue.open) return miss(bank, time, 'early');
  const chain = (bank.chain ?? 0) + 1;
  const points = ringPrize(chain, show, cue.perfect);
  const grade: Grade = cue.perfect ? 'perfect' : 'good';
  const turn = bank.turn + 1;
  const win = {
    ...bank,
    turn,
    chain,
    pot: bank.pot + points,
    held: undefined,
    last: {
      at: time,
      grade,
      delta: -cue.until,
      points,
      rider: show.waiting.length > 0,
    },
  };
  if (!bounceFires(bank)) return win;
  const paid = boost(win, time, show, 'bounce');
  return turn === RINGS.count ? close(paid, 'banked', time) : paid;
}

/** Briefly hold the verdict, leaving a clear approach to the next ring. */
export function recentGrade(bank: Bank, time: number) {
  if (!bank.last || bank.state !== 'live') return;
  if (bank.untimed)
    return time - bank.last.at < RINGS.recovery ? bank.last : undefined;
  if (
    time - bank.last.at <
    Math.min(0.55, ringAt(bank.turn) - bank.last.at - 0.48)
  )
    return bank.last;
  return;
}

/** Ordered transitions allow one HUD update per grade at low refresh rates. */
export function bankTiming(bank: Bank, time: number) {
  const cue = bankCue(bank, time);
  if (!cue) return bank.state === 'banked' ? 200 : 201;
  const zone = cue.perfect ? 3 : cue.open ? 2 : Number(cue.ready);
  return (
    bank.turn * 16 +
    zone +
    4 * Number(canBank(bank, time)) +
    8 * Number(!!recentGrade(bank, time))
  );
}

/** The brakes wait for a paid dash. The camera can anticipate them from
 * this same receipt even if a replay jumps straight to the finish. */
export function brakeAt(bank?: Bank) {
  if (!bank || bank.state === 'live') return Infinity;
  const burst = burningBoost(bank);
  return (
    Math.max(
      12.6,
      bank.closedAt ?? 0,
      burst ? burst.at + boostSpan(burst.points) : 0,
    ) - 0.07
  );
}

/** The carriage has to reach a real surface in time to show the hit. */
export const CARRIAGE_FINISH = { cutoff: 1.88, hold: 0.78 } as const;

/** Only a completed shoe drop can bring down the curtain. */
export function bankSettled(
  bank: Bank,
  time: number,
  stomp?: { at: number; strike?: { at: number } },
  hold: number = CARRIAGE_FINISH.hold,
) {
  if (bank.closedAt === undefined || !stomp) return false;
  return (
    (!stomp.strike && time - stomp.at >= CARRIAGE_FINISH.cutoff) ||
    (time - stomp.at >= 0.79 &&
      stomp.strike !== undefined &&
      time - stomp.strike.at >= hold)
  );
}
