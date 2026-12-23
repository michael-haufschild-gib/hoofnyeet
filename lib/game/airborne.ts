import { gout } from './acts/crossing';
import { spraySound } from './audio/mix/runway';
import { deliveryRings } from './data/course-tuning';
import { prepareLanding, windStep } from './data/landing-wave';
import { RIVAL_SOUNDS, ROADSIDE } from './data/roadshow';
import { scoreJury } from './acts/jury';
import { unwind } from './acts/freestyle';
import { catchRadius, stuntAngle } from './equipment/stunts';
import { leak, whisk } from './equipment/air';
import { unspool } from './crew/viscera';
import { judgeFlight } from './crew/rally';
import { slipstream, swim } from './crew/mackerel';
import { checkRecruitment, rollRate } from './crew/flight';
import { ovationReady } from './catalogue/combinations';
import { completeTrick, routineRing, TRICKS } from './routine';
import { strafe } from './mayhem/toll';
import { event, land, PHYSICS, TRACK, say, type GameState } from './game-state';

/** Gravity, wind and drag for one flight tick, returning the previous position. */
function integrateFlight(s: GameState, dt: number) {
  const { x: oldX, y: oldY } = s;
  s.vy += PHYSICS.gravity * s.mod.gravity * dt;
  s.vx = windStep(s.vx, s.mod.wind, dt);
  s.x += s.vx * dt;
  const before = slipstream(s, s.phaseTime - dt);
  const crest = slipstream(s, s.phaseTime);
  s.y += s.vy * dt + (crest - before);
  return { oldX, oldY, before, crest };
}

/**
 * Lift carries the pony along a visible high-altitude lane. It continues to
 * decay under gravity, so flaps and world gravity still determine airtime.
 * Only entering the lane awards its boost; remaining in it cannot farm one.
 */
function enterJetstream(
  s: GameState,
  oldY: number,
  before: number,
  crest: number,
) {
  // Use the same tolerance on both sides. A bullseye can place the
  // hooves exactly on the seam and otherwise lose the entry entirely.
  const timed = (s.contentVersion ?? 0) >= 11;
  if (s.y >= crest + (timed ? 1e-8 : 0)) {
    if (s.skim && s.y >= crest + 2) delete s.skim;
    return;
  }
  s.y = crest;
  if (oldY <= before + 1e-8) return;
  // A ring can dip the horse less than two pixels and put it straight
  // back in the stream. A real dive or a strong flap earns another boost.
  if (s.skim && s.vy >= -PHYSICS.ringLift) return;
  if (timed) s.skim = true;
  s.vx += PHYSICS.jetstreamBoost;
  event(s, 'glide', PHYSICS.jetstreamBoost);
  say(s, 'THE EXPRESS MANE! +45 MOMENTUM');
}

/** Adds the applause cue an ovation earns, which refunds one flap. */
function awardOvation(s: GameState) {
  const cue = {
    id: `${s.round}-combo-organ-applause`,
    kind: 'organ-applause' as const,
    at: s.time,
    x: s.x,
    y: s.y - 65,
    vx: s.vx,
    vy: s.vy,
    seed: s.seed,
  };
  s.combinations = [...(s.combinations ?? []), cue];
  s.flaps++;
  s.events.push({
    kind: 'synergy',
    id: cue.id,
    sound: cue.kind,
    x: cue.x,
    y: cue.y,
    value: 0.8,
  });
}

/** Credits the judged routine for a rotation that has just closed. */
function scoreCompletedTrick(s: GameState) {
  if (!s.routine?.active) return;
  const before = s.routine.artistry;
  s.routine = completeTrick(s.routine, {
    time: s.time,
    x: s.x,
    y: s.y,
    base: s.mod.style,
  });
  s.style += s.routine.artistry - before;
}

/** Names a finished rotation: the trick when it was clean, the tally otherwise. */
function flipHeadline(s: GameState) {
  const elements = s.routine?.elements;
  const last = elements?.[elements.length - 1];
  if (last?.clean) return `${TRICKS[last.trick].name.toUpperCase()}!`;
  return `${s.flips > 1 ? s.flips + '× ' : ''}UNSTABLE GYMNASTICS! +${s.mod.style}`;
}

/** Closes a rotation: scores it, may award an ovation, and announces it. */
function completeFlip(s: GameState) {
  s.flipActive = false;
  s.flipProgress = 0;
  s.rotation = 0;
  s.flips++;
  whisk(s);
  s.style += s.mod.style;
  scoreCompletedTrick(s);
  if (
    ovationReady(
      s.equipment,
      s.routine,
      s.combinations ?? [],
      s.flaps,
      s.maxFlaps,
    )
  )
    awardOvation(s);
  if (s.flips <= 3) s.vx += 30;
  event(s, 'flip');
  say(s, flipHeadline(s));
}

/** Advances an open rotation, closing it on the final turn. */
function advanceFlip(s: GameState, dt: number) {
  if (!s.flipActive) return;
  const rate = rollRate(s);
  s.flipProgress += (dt * rate) / (PHYSICS.flipTime * s.mod.flip);
  s.rotation = stuntAngle(s);
  if (s.flipProgress >= 1) {
    completeFlip(s);
    unwind(s);
  }
}

/** Collects any delivery ring the pony has reached this tick. */
function collectRings(s: GameState) {
  deliveryRings(s).forEach((ring, i) => {
    if (s.rings.includes(i)) return;
    if (Math.hypot(s.x - ring.x, s.y - ring.y) >= catchRadius(s)) return;
    s.rings.push(i);
    s.vx += 60;
    s.vy -= PHYSICS.ringLift;
    s.style += 75;
    if (s.routine) s.routine = routineRing(s.routine, 75);
    event(s, 'ring');
    say(s, 'EXPRESS DELIVERY! +75');
  });
}

const returnShot = TRACK.trampoline + ROADSIDE.first + ROADSIDE.contact;

// One quiet recording at the first rebound. The rig owns the picture, and
// the sound has no interaction with the gates, distance, or impact clock.
function heckle(s: GameState, oldX: number) {
  if (oldX >= returnShot || s.x < returnShot || (s.contentVersion ?? 0) < 10)
    return;
  s.events.push({
    kind: 'crew',
    foley: true,
    id: s.round + '-backfire',
    sound: RIVAL_SOUNDS[s.world],
    x: returnShot,
    y: -90,
    value: 0.42,
  });
}

function sprayInFlight(s: GameState, dt: number) {
  if (s.phaseTime - dt < gout.rise && s.phaseTime >= gout.rise)
    spraySound(s, 'rise');
  if (s.phaseTime - dt < gout.fall && s.phaseTime >= gout.fall)
    spraySound(s, 'fall');
}

/** One airborne tick: physics, the jetstream lane, tricks, rings and touchdown. */
export function stepFlight(s: GameState, dt: number) {
  const { oldX, oldY, before, crest } = integrateFlight(s, dt);
  enterJetstream(s, oldY, before, crest);
  heckle(s, oldX);
  leak(s);
  sprayInFlight(s, dt);
  const touchdown = oldY < 0 && s.y >= 0;
  const prior = s.routine;
  checkRecruitment(s, touchdown);
  swim(s);
  if (s.bill?.apex === 'rally') judgeFlight(s);
  const from = s.rotation;
  advanceFlip(s, dt);
  if (prior !== s.routine) scoreJury(s);
  collectRings(s);
  unspool(s, dt);
  s.maxHeight = Math.max(s.maxHeight, -s.y / 10);
  s.distance = Math.max(0, (s.x - TRACK.trampoline) / 10);
  strafe(s);
  if (touchdown) {
    if ((s.contentVersion ?? 0) >= 11 && dt > 0) {
      // The contact solver also owns the tick that crossed the floor.
      // Give it the start of that segment, not a second run at its end.
      s.impactStartX = oldX;
      const turn = s.rotation - from;
      s.impactSpin = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
    }
    s.x = oldX + ((s.x - oldX) * -oldY) / (s.y - oldY);
    land(s);
  } else prepareLanding(s);
}
