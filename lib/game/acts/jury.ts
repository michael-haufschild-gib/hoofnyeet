import type { FlightCrew } from '../catalogue/crew';
import { quiet } from '../catalogue/encores/antics';
import type { CrashFrame } from '../catalogue/wreck';
import type { Routine } from '../routine';
import type { AirAct, Cameo, Trio, Verdict } from './receipts';

export type { Verdict } from './receipts';

/** In paddle order, in the arena and on the scorecard. */
export const GEESE = [
  {
    seat: 0,
    taste: 'Spin',
    name: 'Madame Vertigo',
    face: 'spinJudge',
    delight: 'spinEcstatic',
    color: 0xe4bcff,
  },
  {
    seat: 1,
    taste: 'Filth',
    name: 'Lord McWhiff',
    face: 'filthJudge',
    delight: 'filthEcstatic',
    color: 0xc7f478,
  },
  {
    seat: 2,
    taste: 'Wreck',
    name: 'Dr. Headbutt',
    face: 'wreckJudge',
    delight: 'wreckEcstatic',
    color: 0xff967f,
  },
] as const;

interface JuryFacts {
  contentVersion?: number;
  reactive: boolean;
  launched: boolean;
  time: number;
  crew?: Pick<FlightCrew, 'team'>;
  airAct?: Pick<AirAct, 'wings'>;
  wreck: Pick<CrashFrame, 'time' | 'show' | 'settled'> | null;
  routine?: Routine;
  style: number;
}

/** A tenth of a point buys five style. Integer awards avoid rounding drift. */
export function judgeTip(mark: number) {
  return Math.round(mark * 50);
}

/** Old programmes only had a verdict after the first completed trick.
 * A current performance can win over the last two birds without turning. */
export function judged(r?: Routine): r is Routine & { settled: true } {
  return !!r?.settled && (!!r.jury || r.completed > 0);
}

/** The most excited judge wakes the cannibal paddle. McWhiff wins ties. */
export function loudest(marks: Trio) {
  const first = marks[0] > marks[1] ? 0 : 1;
  return marks[2] > marks[first] ? 2 : first;
}

function cap(tenths: number) {
  return Math.min(100, tenths) / 10;
}

// Loud first move, then smaller steps so a casual tap gets an immediate
// reaction. Each goose has two ways in. There is no timing test or penalty.
function spin(rolls: number, riders: number) {
  return cap(
    Math.min(20, rolls * 20) + Math.min(30, rolls * 6) + rolls * 3 + riders * 5,
  );
}

function filth(wings: number, farts: number) {
  const spit = Math.min(14, wings * 14) + Math.min(21, wings * 3) + wings;
  // After sixteen free presses the goose pays by the pair, at any pace.
  const taps = Math.min(farts, Math.ceil((farts + 16) / 2));
  const stink = Math.min(14, farts * 14) + Math.min(12, farts * 2) + taps;
  return cap(spit + stink);
}

/** Only the first changes of hand on the ground earn Wreck credit. */
export const SWAP_LIMIT = 14;

function wreck(bounces: number, punches: number, switches: number) {
  return cap(
    Math.min(12, bounces * 12) +
      bounces * 5 +
      punches +
      Math.min(SWAP_LIMIT, switches),
  );
}

/** A near miss in actual moves. Hold all the other receipts fixed, so
 * another rider or a lucky switch can only improve this projection. */
export function shortOfTen(
  jury: Verdict,
  move: 'rolls' | 'farts' | 'wings' | 'punches',
) {
  const j = { ...jury };
  function rate() {
    if (move === 'rolls') return spin(j.rolls, j.riders);
    if (move === 'punches') return wreck(j.bounces, j.punches, j.switches);
    return filth(j.wings, j.farts);
  }
  const base = rate();
  if (base < 9 || base === 10) return;
  for (let n = 1; n <= 4; n++) {
    j[move]++;
    if (rate() === 10) return n;
  }
  return;
}

function kicks(marks: Trio, previous: Verdict | undefined, time: number): Trio {
  const at = (i: number) =>
    (previous?.marks[i] ?? 0) !== marks[i] ? time : (previous?.at[i] ?? -10);
  return [at(0), at(1), at(2)];
}

const SOLO_HOLD = 0.74;
/** Seconds after touchdown when a new grade may call back a solo goose. */
export const JURY_EXIT = 4.7;

/** Give the freshest other paddle one turn after the current solo.
 * Use the recorded marks so the handoff needs no further input or frame history.
 * Ties keep the same seating priority as loudest, including same-tick taps. */
export function soloAt(jury: Verdict, time: number): Cameo | undefined {
  const lead = jury.cameo;
  if (!lead || time < lead.since + SOLO_HOLD) return lead;
  const first = lead.seat === 1 ? 0 : 1;
  const other = lead.seat === 2 ? 0 : 2;
  const seat = jury.at[other] > jury.at[first] ? other : first;
  if (jury.at[seat] < lead.since) return lead;
  return { seat, since: lead.since + SOLO_HOLD };
}

function speak(at: Trio, time: number, r: Routine): Cameo | undefined {
  const previous = r.jury;
  const seat = loudest(at);
  if (at[seat] !== time) return previous?.cameo;
  const exit = (r.verdictAt ?? Infinity) + JURY_EXIT;
  // A mark shown by the full panel cannot hold the first solo after it leaves.
  if (previous?.cameo && (time < exit || previous.cameo.since >= exit)) {
    const last = soloAt(previous, time);
    if (last && time < last.since + SOLO_HOLD) return last;
  }
  return { seat, since: time };
}

function grade(s: JuryFacts, r: Routine): Verdict {
  const { completed: rolls, jury: previous } = r;
  const riders = s.crew?.team.length ?? 0;
  const wings = s.airAct?.wings ?? 0;
  const show = s.wreck?.show;
  const bounces = show?.bounces ?? 0;
  const hands = show?.antics ?? quiet;
  const punches = hands.punchTaps ?? hands.punches;
  const farts = hands.fartTaps ?? hands.farts;
  const switches = hands.switches;
  const marks: Trio = [
    spin(rolls, riders),
    filth(wings, farts),
    wreck(bounces, punches, switches),
  ];
  // After the eye stalks rise, a scoring change can't move the mouth
  // to a different seat halfway through a bite.
  const at = kicks(marks, previous, s.time);
  const chewing = previous && (s.wreck?.time ?? 0) >= 2.4;
  return {
    rolls,
    riders,
    wings,
    farts,
    punches,
    bounces,
    switches,
    marks,
    at,
    cameo: speak(at, s.time, r),
    hungry: chewing ? previous.hungry : loudest(marks),
    paid: 0,
  };
}

/** Regrade on a real input, turn, pickup or impact. The last shoe closes
 * both controls and tips the pony once, including a no-trick performance. */
export function scoreJury(s: JuryFacts) {
  const r = s.routine;
  if (!r || !s.reactive || !s.launched || (s.contentVersion ?? 0) < 10) return;
  const jury = grade(s, r);
  if (s.wreck?.show?.stomp || s.wreck?.settled) {
    jury.paid = jury.marks.reduce((n, mark) => n + judgeTip(mark), 0);
    s.style += jury.paid - (r.jury?.paid ?? 0);
  }
  s.routine = { ...r, jury };
}
