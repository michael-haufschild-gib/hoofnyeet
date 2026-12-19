import { chargeAt, CURTAIN, ringAt, RINGS } from './banking';
import { RHYTHM, reboundAt, type BankShot, type Pinball } from '../crash-show';
import { CRASH_DURATION } from '../escalation';

// The latest possible fourth Polka ends 0.765 s after the left beat.
// All 69 live ticks fit before the next green rebound, including grace.
const first = reboundAt(RHYTHM.count - 4) + 0.8;
const epsilon = 1e-8;

/** Seconds on the crash clock. Gold at the tip buys two cushion contacts. */
export const TABLE = {
  first,
  gap: RHYTHM.gap,
  enter: first - 1.19,
  feed: 0.5,
  roll: 0.575,
  trip: 0.225,
  end: CRASH_DURATION,
};

// Even a late good shot pots before the following ball enters the chute.
// Gold adds the second cushion. Only a bounce can pull the flipper.
function linked(count: number, gap: number) {
  const firstBounce = ringAt(count - 3) - RINGS.green;
  return {
    ...TABLE,
    first: firstBounce,
    gap,
    enter: firstBounce - 0.94,
    feed: 0.18,
    end: ringAt(count - 1) + 1.29,
  };
}

const shortTable = linked(RINGS.interval, RINGS.gap);
const fullTable = linked(RINGS.count, RINGS.encoreGap);
const freeTable = { ...fullTable, first: chargeAt(RINGS.count - 3) };

/** Use the table’s own release schedule in crash seconds, including in replays. */
export function cabinet(table?: Pinball) {
  if (!table?.auto) return TABLE;
  if (table.queued !== undefined) return freeTable;
  return table.encore ? fullTable : shortTable;
}

function rollTime(turn: number) {
  return first + turn * RHYTHM.gap;
}

// Keep the tooth on the flipper until the player bounces. After a late
// pot, allow three ticks for the bite. Even a burst on the last three
// legal recovery ticks can then finish all three flights before the fade.
function nextTooth(table: Pinball, time: number) {
  let { first: start, feed } = freeTable;
  let turn = 0;
  while (turn < 2) {
    const pot = table.shots[turn]?.potted;
    if (pot === undefined) break;
    const ready = pot + 3 / 120;
    const next = Math.max(freeTable.first + (turn + 1) * freeTable.gap, ready);
    const fall = Math.min(freeTable.feed, next - ready);
    if (time + epsilon < next - fall) break;
    turn++;
    start = next;
    feed = fall;
  }
  return {
    turn,
    start,
    feed,
    side: turn === 1 ? -1 : 1,
    close: table.queued ? freeTable.end : CURTAIN,
  };
}

/** One ball per turn, always starting after the previous ball has arrived. */
export function serveAt(time: number, table?: Pinball) {
  const { first, feed, gap, end } = cabinet(table);
  if (time + epsilon < first - feed || time >= end) return;
  if (table?.queued !== undefined) return nextTooth(table, time);
  const turn = Math.min(2, Math.floor((time + epsilon - first + feed) / gap));
  const start = first + turn * gap;
  return {
    turn,
    start,
    feed,
    side: turn === 1 ? -1 : 1,
    close: start + TABLE.roll,
  };
}

function quote(
  previous: BankShot | undefined,
  turn: number,
  at: number,
  serve?: number,
  gold?: boolean,
): BankShot {
  const ticks = (at - rollTime(turn) + epsilon) * 120;
  const banks =
    serve === undefined
      ? ticks < 33
        ? 0
        : ticks < 52
          ? 1
          : 2
      : 1 +
        Number(
          gold ?? Math.abs(at - serve - RINGS.green) <= RINGS.gold + epsilon,
        );
  const linked = previous?.potted !== undefined && previous.turn === turn - 1;
  const chain = linked ? previous.chain + 1 : 1;
  const result = { turn, at, banks, chain, points: 50 * chain * (banks + 1) };
  return serve === undefined ? result : { ...result, serve };
}

/** Pads, aim lights and the judge use one quote, including the drain edge. */
export function pinballCue(
  table: Pinball | undefined,
  time: number,
  gold?: boolean,
) {
  if (!table || table.queued === 0) return;
  const serve = serveAt(time, table);
  if (!serve || time + epsilon >= serve.close) return;
  const previous = table.shots[table.shots.length - 1];
  if (previous?.turn === serve.turn) return;
  const shot =
    time + epsilon < serve.start
      ? undefined
      : quote(
          previous,
          serve.turn,
          time,
          table.auto ? serve.start : undefined,
          gold,
        );
  return { shot, serve };
}

/** Half the distance between cushion contacts in local table units. */
export const RAIL = 104;

function run(t: number) {
  return Math.min(1, Math.max(0, t / TABLE.roll));
}

/** The ball sits on the high root, crosses the dip and rises at the tip. */
export function rolling(t: number, side: number) {
  const u = run(t);
  return {
    x: side * (u * 2 - 1) * 72,
    y: 149 - 10 * Math.cos((u - 0.11) * Math.PI * 1.6),
  };
}

/** More banks mean a faster shot, but still a slightly longer flight. */
export function flightTime(shot: BankShot) {
  return (39 + 8 * shot.banks) / 120;
}

function launch(shot: BankShot) {
  const side = shot.turn === 1 ? -1 : 1;
  const p = rolling(shot.at - (shot.serve ?? rollTime(shot.turn)), side);
  return { x: p.x, y: p.y, side, dx: 2 * side * RAIL * shot.banks - p.x };
}

/** Fold the flight at each brass cushion without integrating tiny substeps. */
export function acrossRails(straight: number) {
  if (Math.abs(straight) <= RAIL) return straight;
  return RAIL - Math.abs(((straight + 5 * RAIL) % (4 * RAIL)) - 2 * RAIL);
}

/** Mirror the pocket across each bank. The unfolded path is a parabola.
 * Folding at the true cushions reverses horizontal velocity, not gravity. */
export function bankPosition(shot: BankShot, progress: number) {
  const p = launch(shot);
  const u = Math.max(0, Math.min(1, progress));
  const straight = p.x + p.dx * u;
  const x = acrossRails(straight);
  const drop = 430 * flightTime(shot) ** 2;
  return { x, y: (1 - u) * (p.y - drop * u) };
}

/** Absolute contact time for the first or second bank of the shot. */
export function railTime(shot: BankShot, index: number) {
  const p = launch(shot);
  const wall = p.side * RAIL * (2 * index + 1);
  return shot.at + (flightTime(shot) * (wall - p.x)) / p.dx;
}
