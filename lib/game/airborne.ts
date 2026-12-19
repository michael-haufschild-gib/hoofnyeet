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
import {
  event,
  land,
  PHYSICS,
  RINGS,
  TRACK,
  say,
  type GameState,
} from './game-state';

/** Gravity, wind and drag for one flight tick, returning the previous position. */
function integrateFlight(s: GameState, dt: number) {
  const { x: oldX, y: oldY } = s;
  s.vy += PHYSICS.gravity * s.mod.gravity * dt;
  s.vx += s.mod.wind * dt;
  s.vx *= Math.exp(-0.018 * dt);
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
  if (s.y >= crest) return;
  s.y = crest;
  if (oldY <= before + 1e-8) return;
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
  RINGS.forEach((ring, i) => {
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

/** One airborne tick: physics, the jetstream lane, tricks, rings and touchdown. */
export function stepFlight(s: GameState, dt: number) {
  const { oldX, oldY, before, crest } = integrateFlight(s, dt);
  enterJetstream(s, oldY, before, crest);
  leak(s);
  const touchdown = oldY < 0 && s.y >= 0;
  const prior = s.routine;
  checkRecruitment(s, touchdown);
  swim(s);
  if (s.bill?.apex === 'rally') judgeFlight(s);
  advanceFlip(s, dt);
  if (prior !== s.routine) scoreJury(s);
  collectRings(s);
  unspool(s, dt);
  s.maxHeight = Math.max(s.maxHeight, -s.y / 10);
  s.distance = Math.max(0, (s.x - TRACK.trampoline) / 10);
  if (touchdown) {
    s.x = oldX + ((s.x - oldX) * -oldY) / (s.y - oldY);
    land(s);
  }
}
