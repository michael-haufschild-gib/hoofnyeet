import type { FlightCrew, RoyalCourt } from '../catalogue/crew';
import { random } from '../content';
import { PHYSICS, type GameState } from '../game-state';
import {
  creditFlair,
  deliberate,
  hornDelay,
  openBoarding,
  stillAloft,
} from './flight';

/** A pair of bloomers spends this long airborne before reaching the bench. */
export const TOSS = 0.325;
/** The visible water spout takes one eighth of a second per seat. */
export const RIPPLE_GAP = 0.125;

/** Judges rise after the first guest. A full fourth roll can still aim. */
export const SESSION = 5.4;

function served(court: RoyalCourt, seat: number) {
  return court.hits.some((h) => h.seat === seat);
}

/** Whole style points stolen on impact, never on launch or on a miss. */
export function prize(court: RoyalCourt, seat: number) {
  return seat === court.queen ? 300 : 100;
}

// Already empty seats need no second splash. This can save a real
// last-second hit after an off-centre first throw.
function ripple(court: RoyalCourt) {
  let length = 0;
  for (let seat = 0; seat < 3; seat++) {
    if (!served(court, seat))
      length = Math.max(length, Math.abs(court.queen - seat));
  }
  return length * RIPPLE_GAP;
}

const WIND_UP = 0.04;
const REACTION = 0.3;
const SHORT_APPROACH = WIND_UP + 2 * 0.09;

interface LoadedCourt extends RoyalCourt {
  hold?: number;
}

function normalHold(duration: number) {
  return Math.min(0.37, duration * 0.56);
}

// Lock the pace at load time so a lift ring cannot move a lit target.
// A short jump cuts the approach to two 90 ms seats, leaving the player
// time to react before the last ripple would miss the ground cutoff.
function load(s: GameState, court: RoyalCourt): LoadedCourt {
  const next: LoadedCourt = { ...court, primed: s.flips };
  if (!deliberate(s) || openBoarding(s)) return next;
  const duration = PHYSICS.flipTime * s.mod.flip;
  const hold = normalHold(duration);
  const plain = (duration - WIND_UP - hold) / 2;
  const open = WIND_UP + (2 - court.queen) * plain;
  const enough = stillAloft(s, open + REACTION + TOSS + ripple(court));
  next.hold = enough ? hold : Math.max(hold, duration - SHORT_APPROACH);
  return next;
}

// The rotating rump loads an elastic sling. Its shadow sweeps right to left
// and catches on the queen's crown just long enough to react on a 15 Hz phone.
function sweep(duration: number, spin: number, court: LoadedCourt) {
  const seat = court.queen;
  const time = duration * spin - WIND_UP;
  const gold = court.hold ?? normalHold(duration);
  const plain = (duration - WIND_UP - gold) / 2;
  const enter = (2 - seat) * plain;
  if (time < enter) return 2.5 - time / plain;
  const held = time - enter;
  return seat + 0.5 - (held < gold ? held / gold : 1 + (held - gold) / plain);
}

function charging(s: GameState) {
  return (s.flaps ? s.flapCooldown : hornDelay(s)) > 0;
}

/** Rolls must begin with a charged wing or horn. Waiting out a cooldown
 * halfway through a turn can't suddenly put pants on the horse. */
export function loadWaistband(s: GameState) {
  const crew = s.crew;
  const court = crew?.rally;
  if (!crew || !court || served(court, court.queen)) return;
  const age = s.phaseTime - court.since;
  if (age < 0.15 || age + PHYSICS.flipTime * s.mod.flip > SESSION) return;
  if (charging(s)) return;
  if (court.shot && s.phaseTime < court.shot.at + TOSS) return;
  s.crew = { ...crew, rally: load(s, court) };
}

/** Same predicted seat for the live cue, release and replay. No launch
 * too late for the wave to reach the last remaining occupied throne. */
export function targetQueen(s: GameState) {
  const court = s.crew?.rally;
  if (s.phase !== 'flight' || !s.flipActive || !court) return;
  if (court.primed !== s.flips || court.shot?.turn === s.flips) return;
  if (charging(s) || !stillAloft(s, TOSS + ripple(court))) return;
  // On live courses the elastic snaps onto the crown as soon as it loads.
  if (openBoarding(s)) return { lane: court.queen, open: true };
  const lane = sweep(PHYSICS.flipTime * s.mod.flip, s.flipProgress, court);
  return { lane, open: Math.round(lane) === court.queen };
}

function cue(s: GameState, sound: string) {
  s.events.push({ kind: 'crew', sound, x: s.x, y: s.y - 45, value: 0.7 });
}

/** Only a real wing or a recovered horn releases the waistband. Their
 * existing physics and duet timing still run on the ordinary input path. */
export function flingPants(s: GameState) {
  const crew = s.crew;
  const aim = targetQueen(s);
  if (!crew?.rally || !aim) return;
  const shot = {
    at: s.phaseTime,
    turn: s.flips,
    angle: s.rotation,
    lane: aim.lane,
  };
  s.crew = { ...crew, rally: { ...crew.rally, shot } };
  cue(s, 'foley-twang');
}

function arrive(s: GameState, crew: FlightCrew) {
  if (s.phaseTime < 1.5 || !stillAloft(s, 0.8)) return;
  const draw = random(s.seed ^ 0x62617468);
  const rally = { since: s.phaseTime, queen: Math.floor(draw() * 3), hits: [] };
  s.crew = { ...crew, rally };
}

type Shot = NonNullable<RoyalCourt['shot']>;

function strikes(court: RoyalCourt, shot: Shot, seat: number, age: number) {
  if (served(court, seat)) return false;
  const aim = Math.round(shot.lane);
  const delay = aim === court.queen ? Math.abs(aim - seat) * RIPPLE_GAP : 0;
  return age + 1e-8 >= TOSS + delay && (aim === seat || aim === court.queen);
}

function verdicts(s: GameState, court: RoyalCourt, shot: Shot, age: number) {
  let hits = court.hits;
  for (let seat = 0; seat < 3; seat++) {
    if (!strikes(court, shot, seat, age)) continue;
    hits = [...hits, { seat, at: s.phaseTime, turn: shot.turn }];
    creditFlair(s, prize(court, seat));
    cue(s, seat === court.queen ? 'foley-gargle' : 'squish');
  }
  return hits;
}

/** A crown strike unseats the neighbours in two waves. Each occupied
 * toilet awards once. Mid-air announcements cannot change speed or lift. */
export function judgeFlight(s: GameState) {
  const crew = s.crew;
  if (!crew || !s.reactive) return;
  const court = crew.rally;
  if (!court) return arrive(s, crew);
  const shot = court.shot;
  if (!shot || court.hits.length === 3) return;
  const age = s.phaseTime - shot.at;
  if (age + 1e-8 < TOSS) return;
  const hits = verdicts(s, court, shot, age);
  if (hits !== court.hits) s.crew = { ...crew, rally: { ...court, hits } };
}
