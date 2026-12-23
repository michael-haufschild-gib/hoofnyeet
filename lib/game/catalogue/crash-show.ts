import type { Action } from '../acts/receipts';
import { eggOn, type Antics } from './encores/antics';
import { jumpLink, type Link } from './encores/link';
import { bankCue, bounceFires, canBank, type Bank } from './encores/banking';
import type { Playbill } from '../acts/casting';
import type { CrewId, FlightCrew } from './crew';

/** Extra riders available once the horse has fired every passenger. */
export const VOLUNTEER_LIMIT = 2;

interface Reply {
  at: number;
  hit: boolean;
}

interface Stitch {
  at: number;
  bodyId: number;
}

/** Each stitch names one Rapier body. Record cuts in simulation seconds so
 * a rewind knows which end of the thread is still attached. */
export interface StitchUp {
  links: readonly Stitch[];
  leadId?: number;
  yank?: Stitch;
  cutAt?: number;
}

/** The recorded launch belongs to a real press. Only arrival pays it out. */
export interface BankShot {
  turn: number;
  at: number;
  banks: number;
  chain: number;
  points: number;
  potted?: number;
  /** Feed instant when the flipper follows the short show's bounce. */
  serve?: number;
}

/** A fresh machine has no receipts. Old incidents have no machine at all. */
export interface Pinball {
  auto?: true;
  /** Only the extended table feeds balls on sweeps eight through ten. */
  encore?: true;
  /** Paid bounces awaiting the next tooth. Absent on timed machines. */
  queued?: number;
  shots: readonly BankShot[];
  puntAt?: number;
}

/** An empty duet invites two answers. An absent duet belongs to an older
 * recording or a failed launch and never gets a new actor on playback. */
export interface Duet {
  first?: Reply;
  second?: Reply;
  bite?: { at: number; x: number; y: number; bodyId: number };
}

/** Seven rebounds, each four beats apart. Taps are judged in simulation time. */
export const RHYTHM = {
  first: 2.4,
  gap: 1.75,
  count: 7,
  good: 0.37,
  perfect: 0.145,
  recovery: 0.32,
};

/** The seventh rebound carries late grace until 13.27 crash seconds. */
export const STOMP_READY = 13.3;

/** Duration of the upward tuck before the wreck plummets, in crash seconds. */
export const STOMP_WINDUP = 0.3;

/**
 * Quote the next press in havoc points, from the same pixel coordinates as
 * the camera. A clean apex lasts 100 px/s across the top of a flight arc.
 * Forward speed buys more because a dive surrenders that much more coast.
 */
export function stompCharge({
  focusY,
  velocityX = 0,
  velocityY = 0,
}: {
  focusY: number;
  velocityX?: number;
  velocityY?: number;
}) {
  const height = Math.max(0, -focusY - 40);
  const lift = Math.min(1, height / 100);
  const speed = Math.min(1280, Math.max(0, velocityX));
  const timing = Math.max(0, Math.min(1, (250 - Math.abs(velocityY)) / 200));
  const apex = lift === 1 && timing === 1;
  // Time aloft grows with the square root of height. Rolling distance
  // grows with speed squared. Only a supported impact banks this quote.
  const carry = (speed + 220) * Math.sqrt(height / 250) + speed ** 2 / 1200;
  const power = Math.min(4950, lift * carry) * (0.25 + 0.75 * timing);
  const energy = Math.sqrt(power / 4950);
  const points = 50 + 25 * Math.round(power / 25);
  return { timing, apex, energy, points };
}

/** A brief warning while rising buys 114ms of reaction time at farm gravity. */
export function stompMeter(w: Parameters<typeof stompCharge>[0]) {
  const charge = stompCharge(w);
  const vy = w.velocityY ?? 0;
  const rising = vy < -50;
  const soon = rising && vy >= -100 && w.focusY <= -140;
  return { charge, rising, soon };
}

/** A finisher starts at the followed body and lands at a real solver contact. */
export interface LastStomp {
  at: number;
  x: number;
  y: number;
  bodyId: number;
  charge: ReturnType<typeof stompCharge>;
  strike?: {
    at: number;
    x: number;
    y: number;
    energy: number;
    points: number;
  };
}

interface BoardingPass {
  friend: CrewId;
  stampede: boolean;
}

/** A tap happens at the followed body. Later playback must use its original origin. */
export interface Rebound {
  at: number;
  x: number;
  y: number;
  index: number;
  grade: 'early' | 'good' | 'perfect';
  earlyCount?: number;
  volunteer?: CrewId;
}

/** A delivery follows actual geometry. The camera can cut back to a distant boss. */
export interface Delivery extends BoardingPass {
  at: number;
  bodyId: number;
  bossId?: number;
}

/** A real delivery and the controlled body it swung with, at the second press. */
export interface Polka {
  at: number;
  index: number;
  chain: number;
  friend: CrewId;
  bodyId: number;
  leadId: number;
}

/** Immutable action receipts shared by all frames until the next input. */
export interface CrashShow {
  /** The wreck arrived under its own momentum, without the old running start. */
  rolling?: true;
  /** Landing second at which the late singer took the stage. */
  curtain?: number;
  antics?: Antics;
  link?: Link;
  bank?: Bank;
  /** New manual shows allow a tap badge. Older footage keeps its scored rebounds only. */
  tapBadge?: true;
  waiting: readonly BoardingPass[];
  calls: number;
  bounces: number;
  perfect: number;
  volunteers: number;
  lastTap?: Rebound;
  lastCall?: Delivery;
  /** Null until the first swing. Older footage has no choreography. */
  polka?: Polka | null;
  stomp?: LastStomp;
  duet?: Duet;
  surgery?: StitchUp;
  pinball?: Pinball;
}

/** A second thumb can claim the same offer. Automatic jets already
 * consume the entire stack and older courses have separate controls. */
export function sharedOffer(show: CrashShow, at: number) {
  const { bank, antics } = show;
  if (!antics || !bank?.untimed || bounceFires(bank)) return;
  if (canBank(bank, at) && bankCue(bank, at)?.ready)
    return { at, show, antics };
  return;
}

/** Both presses have already acted on the rig. Keep the bounce's full
 * stake, pay only the earlier fuel and start the next chain with one.
 * Count the other hand first so dispatch order cannot cost a switch. */
export function pairedCharges(
  offer: NonNullable<ReturnType<typeof sharedOffer>>,
  first: CrashShow,
  second: CrashShow,
  key: Action,
): CrashShow {
  const left = key === 'primary';
  const bounce = left ? second : first;
  const power = left ? first : second;
  const { bank } = bounce;
  if (!bank?.last || !power.bank) throw new Error('Missing paired charge');
  const last = offer.antics.last ?? 'primary';
  const other = last === 'primary' ? 'secondary' : 'primary';
  const hands = eggOn(offer.antics, other, offer.at, true);
  return {
    ...bounce,
    bank: {
      ...bank,
      paid: power.bank.paid,
      boosts: power.bank.boosts,
      pot: bank.last.points,
      chain: 1,
    },
    link: jumpLink(power.link, offer.at, !!bounce.link?.caught),
    antics: eggOn(hands, last, offer.at, true),
  };
}

/** A finisher must never consume a kick, a delivery, or a delayed release. */
export function stompReady(frame: {
  time: number;
  show?: CrashShow;
  kicks: number;
  abilityReady: boolean;
  abilityPending?: boolean;
  settled?: boolean;
}) {
  return (
    frame.time + 1e-8 >= STOMP_READY &&
    !!frame.show &&
    !frame.show.stomp &&
    !frame.show.bank &&
    !frame.show.waiting.length &&
    !frame.kicks &&
    !frame.abilityReady &&
    !frame.abilityPending &&
    !frame.settled
  );
}

/** Copy the boarding order. Only current live launches supply a seed,
 * arming the automatic power and the two-part bounce sequence. */
export function crashLineup(
  crew: FlightCrew,
  bill?: Playbill,
  seed?: number,
): CrashShow {
  const show: CrashShow = {
    duet: !bill || bill.finale === 'opera' ? {} : undefined,
    surgery: bill?.finale === 'surgery' ? { links: [] } : undefined,
    pinball: bill?.finale === 'billiards' ? { shots: [] } : undefined,
    polka: null,
    waiting: crew.team.map(({ friend, stampede }) => ({ friend, stampede })),
    calls: 0,
    bounces: 0,
    perfect: 0,
    volunteers: 0,
  };
  if (seed === undefined) {
    show.tapBadge = true;
  } else {
    show.bank = {
      state: 'live',
      turn: 0,
      pot: 0,
      untimed: true,
      encore: true,
    };
    if (show.pinball) show.pinball = { auto: true, encore: true, shots: [] };
  }
  return show;
}

/** Time the bounce ring reaches its center, in seconds from impact. */
export function reboundAt(index: number) {
  return RHYTHM.first + RHYTHM.gap * index;
}

/** A successful pair clears the entrance up to 260 ms early, enough to
 * switch from a Call finish to a Call lead on a 15 Hz phone. */
export function callGap({ polka, lastCall }: CrashShow) {
  const ordinary = 1.18;
  if (!polka || !lastCall || polka.bodyId !== lastCall.bodyId) return ordinary;
  return Math.min(ordinary, polka.at - lastCall.at + 0.92);
}

/** Seconds until the right pad can deploy the next animal. */
export function callDelay(show: CrashShow, time: number, abilityAge: number) {
  const since = time - (show.lastCall?.at ?? -10);
  return Math.max(0, callGap(show) - since, 0.42 - abilityAge);
}

/** Returns the next eligible beat, including the grace interval just after it. */
export function nextRebound(show: CrashShow, time: number) {
  if (show.bank) return bankCue(show.bank, time);
  const { first, gap, count, good, perfect, recovery } = RHYTHM;
  const last = show.lastTap;
  // Early presses point to the upcoming beat. A previous beat may still be
  // inside its grace window, but it is never eligible a second time.
  const scored = last ? last.index + Number(last.grade !== 'early') : 0;
  const index = Math.max(scored, Math.ceil((time - first - good) / gap));
  if (index >= count) return null;
  const until = reboundAt(index) - time;
  // One premature press still lets the player recover a perfect. Repeated
  // misses on this beat can earn a bounce but never a perfect volunteer.
  const earlyCount =
    last?.index === index && last.grade === 'early'
      ? (last.earlyCount ?? 1)
      : 0;
  return {
    index,
    until,
    ready: !last || time - last.at >= recovery,
    open: until <= good,
    earlyCount,
    perfect: earlyCount < 2 && Math.abs(until) <= perfect,
  };
}
