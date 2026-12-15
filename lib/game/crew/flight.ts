import {
  CREW,
  GATE,
  passGate,
  rollWindow,
  rollLead,
  untilGate,
  onCentre,
  type FlightCrew,
} from '../catalogue/crew';
import { spiralEntry } from '../routine';
import { smitten } from '../equipment/air';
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
  const ticks = beforeCrossing(seconds);
  if (!ticks) return true;
  const gravity = PHYSICS.gravity * s.mod.gravity;
  const descent = STEP * ticks * (s.vy + (gravity * STEP * (ticks + 1)) / 2);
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

/** Only new launched runs judge the first spin in each visible ring. */
export function deliberate(s: GameState) {
  return s.reactive && s.launched && (s.contentVersion ?? 0) >= 8;
}

/** Rolls between guests remain free stunts. Once the bubble is visible,
 * the first press is the attempt, even if the next flip finishes in time. */
export function commitRoll(s: GameState) {
  if (!s.crew || !deliberate(s)) return;
  const until = pickupTime(s);
  if (
    !Number.isFinite(until) ||
    rollWindow(until, PHYSICS.flipTime * s.mod.flip)
  )
    return;
  s.crew = { ...s.crew, early: { gate: s.crew.gate, at: s.phaseTime } };
}

/** Recruitment sees the spin before advanceFlip runs on the crossing tick. */
function crossingProgress(s: GameState, until: number) {
  const duration = PHYSICS.flipTime * s.mod.flip;
  return s.flipProgress + (beforeCrossing(until) * STEP) / duration;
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
  return onCentre(crossingProgress(s, until));
}

/** A roll can finish just before a guest. Never promise that seat or duet. */
export function carriesGuest(s: GameState, until: number) {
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
export function checkRecruitment(s: GameState) {
  if (!s.crew) return;
  const before = photographer(s, s.crew);
  const crew = passGate(before, s.phaseTime, s.flipActive, s.flipProgress);
  s.crew = crew;
  if (before === crew || !crew.last) return;
  s.crew = eyeRoll(s, crew);
  const { points, friend, stampede } = crew.last;
  const origin = { kind: 'crew' as const, x: s.x, y: s.y - 60 };
  if (!points) {
    if (before.streak >= 2) s.events.push({ ...origin, sound: 'fumble' });
    return;
  }
  smitten(s);
  if (crew.last.perfect && deliberate(s)) s.vx += 60;
  creditFlair(s, points);
  s.events.push({
    ...origin,
    sound: `join-${friend}`,
    value: Math.min(6, crew.streak),
  });
  if (stampede) s.events.push({ ...origin, sound: 'stampede' });
  const call = stampede ? 'STAMPEDE!' : CREW[friend].name.toUpperCase() + '!';
  say(s, `${call} +${points}`, 0.9);
}
