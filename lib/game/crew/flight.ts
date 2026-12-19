import {
  CREW,
  GATE,
  passGate,
  rollWindow,
  rollLead,
  untilGate,
  onCentre,
  type FlightCrew,
  type Recruitment,
} from '../catalogue/crew';
import { spiralEntry } from '../routine';
import { smitten } from '../equipment/air';
import { spinVelocity } from '../equipment/stunts';
import { say, PHYSICS, STEP, type GameState } from '../game-state';

/** Gates are judged before touchdown. A roll can score on the landing tick. */
function beforeCrossing(seconds: number) {
  return Math.max(0, Math.ceil((seconds - 1e-8) / STEP) - 1);
}

/**
 * Project the semi-implicit gravity steps through the tick before the target.
 * The next flap or ring can bring a bubble back, but until then the field and
 * both input hints have to agree about what can be caught.
 */
export function stillAloft(s: GameState, seconds: number) {
  return aboveGround(s, beforeCrossing(seconds), s.vy);
}

function aboveGround(s: GameState, ticks: number, vy: number) {
  if (!ticks) return true;
  const gravity = PHYSICS.gravity * s.mod.gravity;
  const descent = STEP * ticks * (vy + (gravity * STEP * (ticks + 1)) / 2);
  return s.y + descent < 0;
}

/** Only advertise the low spiral while this exact roll can still
 * finish. Allow one extra tick for the last division of flipProgress. */
export function canSpiral(s: GameState) {
  return (
    !s.flipActive &&
    spiralEntry(s) &&
    stillAloft(s, PHYSICS.flipTime * s.mod.flip + STEP)
  );
}

/** Hide the final pickup if it would arrive after impact. */
export function pickupTime(s: GameState) {
  if (!s.crew || s.crew.early?.gate === s.crew.gate) return Infinity;
  const until = untilGate(s.crew.gate, s.phaseTime);
  return until <= GATE.warning && stillAloft(s, until) ? until : Infinity;
}

/** Introduced with the original guest judgement in v8. */
export function deliberate(s: GameState) {
  return s.reactive && s.launched && (s.contentVersion ?? 0) >= 8;
}

/** Any air trick on the current course can reserve the approaching seat. */
export function openBoarding(s: GameState) {
  return s.reactive && s.launched && (s.contentVersion ?? 0) >= 10;
}

/** A reservation can start before the incoming guest is visible, but
 * landing first still loses the seat. A flap may put it back in reach. */
export function seatStatus(s: GameState) {
  const c = s.crew;
  if (!c || !openBoarding(s)) return;
  const reserved = c.gate === c.reserved;
  if (s.phase === 'flight') {
    if (!stillAloft(s, untilGate(c.gate, s.phaseTime))) return 'short';
    if (reserved) return 'reserved';
  } else if (reserved && !c.team.length) return 'missed';
  return;
}

/** The pad and animation read the same offer without exposing the old dial. */
export function rollOffer(s: GameState, until: number) {
  if (openBoarding(s))
    return Number.isFinite(until) && s.crew?.reserved !== s.crew?.gate;
  if (s.flipActive) return false;
  return rollWindow(until, PHYSICS.flipTime * s.mod.flip);
}

/** Pin the current guest until the crossing. On archived v8/9 attempts,
 * starting before green still spends that particular opportunity. */
export function commitRoll(s: GameState) {
  if (!s.crew || !deliberate(s)) return;
  if (openBoarding(s)) {
    const { gate, reserved, starred } = s.crew;
    const bonus = Number.isFinite(pickupTime(s)) ? gate : starred;
    if (reserved !== gate || bonus !== starred)
      s.crew = { ...s.crew, reserved: gate, starred: bonus };
    return;
  }
  const until = pickupTime(s);
  if (
    !Number.isFinite(until) ||
    rollWindow(until, PHYSICS.flipTime * s.mod.flip)
  )
    return;
  s.crew = { ...s.crew, early: { gate: s.crew.gate, at: s.phaseTime } };
}

const tucked = 1.38;

/** A second tap makes the horse tuck tighter until this rotation closes. */
export function rollRate(s: GameState) {
  return s.airAct?.queued ? tucked : 1;
}

// Touchdown still credits its final rotation. At the normal rate the
// 102nd addition falls just short of one, so that turn needs tick 103.
function finishesTurn(s: GameState, rate: number, wing = false) {
  const remaining = s.flipActive ? 1 - s.flipProgress : 1;
  const seconds = (remaining * PHYSICS.flipTime * s.mod.flip) / rate;
  const ticks = Math.floor(seconds / STEP + 1e-8);
  return aboveGround(s, ticks, spinVelocity(s, wing));
}

/** A rider can still board on a turn that the floor cuts short. Offer a
 * rescue only while the available move can finish that same spin. */
export function spinRescue(s: GameState) {
  if (s.phase !== 'flight' || !openBoarding(s)) return;
  const rate = rollRate(s);
  if (finishesTurn(s, rate)) return;
  if (s.flaps > 0 && s.flapCooldown <= 0 && finishesTurn(s, rate, true))
    return 'lift';
  if (s.flipActive && !s.airAct?.queued && finishesTurn(s, tucked))
    return 'wind';
  return 'short';
}

/** Recruitment sees the spin before advanceFlip runs on the crossing tick. */
function crossingProgress(s: GameState, until: number) {
  const duration = PHYSICS.flipTime * s.mod.flip;
  const rate = rollRate(s);
  return s.flipProgress + (beforeCrossing(until) * STEP * rate) / duration;
}

/** Invert the discrete gate judge. The last green tick may be the
 * landing tick, and progress advances only after the crossing check. */
export function rollZones(duration: number) {
  const green = rollLead(duration);
  const first = Math.ceil((duration * (0.5 - GATE.centre)) / STEP);
  const last = Math.floor((duration * (0.5 + GATE.centre)) / STEP);
  return {
    green,
    goldStart: Math.min(green, (last + 1) * STEP + 1e-8),
    goldEnd: first * STEP + 1e-8,
  };
}

/** Is a roll starting on this tick (or one already spinning) on target? */
export function centreShot(s: GameState, until: number) {
  if (openBoarding(s)) return s.crew?.starred === s.crew?.gate && !!s.crew;
  return onCentre(crossingProgress(s, until));
}

/** A reserved passenger can join even if the rotation has just finished. */
export function carriesGuest(s: GameState, until: number) {
  if (s.crew && s.crew.reserved === s.crew.gate) return true;
  return s.flipActive && crossingProgress(s, until) < 1;
}

/** Only the last 260ms count. Give human reflexes two extra 15Hz frames to prepare. */
export function duetCue(s: GameState, until: number, wait: number) {
  if (
    s.flaps ||
    wait > 0 ||
    until > GATE.honk + 0.12 ||
    !carriesGuest(s, until)
  )
    return;
  return until <= GATE.honk ? 'now' : 'soon';
}

/** Silence after a flap or honk, measured against the fixed simulation clock. */
export function hornDelay(s: GameState) {
  const last = s.crew?.honkAt ?? -10;
  return Math.max(s.flapCooldown, GATE.recovery - (s.phaseTime - last));
}

/** An empty flap button becomes a musical instrument. It never changes lift. */
export function airHorn(s: GameState) {
  const crew = s.crew;
  if (!crew || s.phaseTime - crew.honkAt < GATE.recovery) return;
  s.crew = { ...crew, honkAt: s.phaseTime };
  s.events.push({ kind: 'crew', x: s.x, y: s.y, sound: 'honk', value: 0.6 });
}

/** Give the judges a discrete line item so the verdict always adds up. */
export function creditFlair(s: GameState, points: number) {
  s.style += points;
  const r = s.routine;
  if (!r) return;
  s.routine = {
    ...r,
    artistry: r.artistry + points,
    crewPoints: (r.crewPoints ?? 0) + points,
  };
}

// Judge at the same instant as the animal, including a catch on the landing
// tick. Only invite him when the pony can physically reach the photo call.
function photographer(s: GameState, crew: FlightCrew) {
  if (crew.gate !== 2 || crew.witness || !s.reactive) return crew;
  if (s.bill ? s.bill.apex !== 'witness' : !s.weather) return crew;
  if (!Number.isFinite(pickupTime(s))) return crew;
  s.events.push({
    kind: 'crew',
    sound: 'foley-shutter',
    value: 0.8,
    x: s.x,
    y: s.y,
  });
  return { ...crew, witness: { since: s.phaseTime } };
}

function eyeRoll(s: GameState, crew: FlightCrew) {
  if (!crew.witness || crew.gate !== 3 || !crew.last) return crew;
  const { at, perfect: won } = crew.last;
  if (won)
    s.events.push({
      kind: 'crew',
      sound: 'foley-cork',
      value: 1,
      x: s.x,
      y: s.y,
    });
  return { ...crew, witness: { ...crew.witness, verdict: { at, won } } };
}

/** Check a crossing at fixed physics rate, independent of frame drops. */
export function checkRecruitment(s: GameState, touchdown = false) {
  if (!s.crew) return;
  const before = photographer(s, s.crew);
  const crew = passGate(
    before,
    s.phaseTime,
    s.flipActive,
    s.flipProgress,
    touchdown && openBoarding(s),
  );
  s.crew = crew;
  if (before === crew || !crew.last) return;
  s.crew = eyeRoll(s, crew);
  announceGuest(s, crew.last, crew.streak);
}

function announceGuest(s: GameState, guest: Recruitment, streak: number) {
  const { points, friend, stampede } = guest;
  const origin = { kind: 'crew' as const, x: s.x, y: s.y - 60 };
  if (!points) {
    if ((guest.lostStreak ?? 0) >= 2)
      s.events.push({ ...origin, sound: 'fumble' });
    return;
  }
  smitten(s);
  if (guest.perfect && deliberate(s)) s.vx += 60;
  creditFlair(s, points);
  s.events.push({
    ...origin,
    sound: `join-${friend}`,
    value: Math.min(6, streak),
  });
  if (stampede) s.events.push({ ...origin, sound: 'stampede' });
  const call = stampede ? 'STAMPEDE!' : CREW[friend].name.toUpperCase() + '!';
  say(s, `${call} +${points}`, 0.9);
}
