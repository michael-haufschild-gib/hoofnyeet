import { steerMove } from '../special/moves';
import { scoreJury } from './jury';
import { launchStunt } from '../equipment/stunts';
import { popBubble } from './shampoo';
import { sneeze } from '../equipment/air';
import { flingPants, loadWaistband } from '../crew/rally';
import { dip } from '../crew/mackerel';
import { airHorn, commitRoll, hornDelay, openBoarding } from '../crew/flight';
import { beginTrick, embellishTrick } from '../routine';
import { PHYSICS, event, say, type GameState } from '../game-state';
import type { Action, AirAct, Turn, Wing } from './receipts';

const fresh: AirAct = {
  wingAt: -10,
  turnAt: -10,
  spitAt: -10,
  spitRotation: 0,
  brainAt: -10,
  wings: 0,
  turns: 0,
  switches: 0,
  queued: false,
};

function change(a: AirAct, key: Action) {
  return a.switches + Number(!!a.last && a.last !== key);
}

function wingBeat(s: GameState, wing: Wing) {
  if (!openBoarding(s)) return;
  const a = s.airAct ?? fresh;
  const t = s.phaseTime;
  if (a.wing === wing && a.wingAt === t) return;
  const burp = wing === 'spit' && t - a.spitAt >= 0.4;
  s.airAct = {
    ...a,
    wing,
    wingAt: t,
    spitAt: burp ? t : a.spitAt,
    spitRotation: burp ? s.rotation : a.spitRotation,
    wings: a.wings + 1,
    switches: change(a, 'primary'),
    last: 'primary',
  };
  scoreJury(s);
  if (burp)
    s.events.push({
      kind: 'crew',
      sound: 'motorboat',
      value: 0.66,
      x: s.x,
      y: s.y - 60,
    });
}

function wind(s: GameState, turn: Turn) {
  if (!openBoarding(s)) return;
  const a = s.airAct ?? fresh;
  const t = s.phaseTime;
  if (a.turn === turn && a.turnAt === t) return;
  const queued = turn === 'wind';
  const bolt = queued && !a.queued && t - a.brainAt > 0.74;
  s.airAct = {
    ...a,
    turn,
    turnAt: t,
    queued,
    brainAt: bolt ? t : a.brainAt,
    turns: a.turns + 1,
    switches: change(a, 'secondary'),
    last: 'secondary',
  };
  commitRoll(s);
  if (bolt)
    s.events.push({
      kind: 'crew',
      sound: 'rattle-brain',
      value: 0.56,
      x: s.x,
      y: s.y - 45,
    });
}

/** Spends a flap: lift, forward push, and an embellishment on an open trick. */
function flap(s: GameState) {
  s.flaps--;
  sneeze(s);
  s.vy -= PHYSICS.flapLift * s.mod.flap;
  s.vx += 28 * s.mod.flap;
  s.flapCooldown = PHYSICS.flapCooldown;
  s.flapPose = 0.45;
  if (s.routine && s.flipActive)
    s.routine = embellishTrick(
      s.routine,
      s.flipProgress,
      s.equipment.includes('beans'),
    );
  say(
    s,
    ['A HORSE OF FEATHER.', 'EMERGENCY JAZZ HANDS!', 'PANIC FLAP!'][
      s.flaps % 3
    ] ?? 'PANIC FLAP!',
  );
  event(s, 'flap');
}

/** Starts a rotation, opening a trick when a routine is being judged. */
function startFlip(s: GameState) {
  if (!openBoarding(s)) commitRoll(s);
  if (s.routine)
    s.routine = beginTrick(s.routine, {
      contentVersion: s.reactive ? s.contentVersion : undefined,
      time: s.time,
      y: s.y,
      vy: s.vy,
      flapPose: s.flapPose,
      beans: s.equipment.includes('beans'),
    });
  launchStunt(s);
  s.flipActive = true;
  s.flipProgress = 0;
  if (s.crew?.rally) loadWaistband(s);
}

function wing(s: GameState) {
  if (s.crew?.rally) flingPants(s);
  if (s.flaps > 0 && s.flapCooldown <= 0) {
    wingBeat(s, 'flap');
    popBubble(s);
    dip(s);
    flap(s);
  } else if (!s.flaps && s.crew && hornDelay(s) <= 0) {
    wingBeat(s, 'honk');
    airHorn(s);
  } else wingBeat(s, 'spit');
}

/** Any additional turn press tightens this roll and winds the next one.
 * One queued move is the limit, however many thumbs are on the screen. */
function interpret(s: GameState, action: Action) {
  if (action === 'primary') return wing(s);
  if (s.flipActive) return wind(s, 'wind');
  wind(s, 'roll');
  startFlip(s);
}

/** Count the side of a successful airborne action after resolving its normal effect. */
export function actFlight(s: GameState, action: Action) {
  const before = s.airAct;
  const flaps = s.flaps;
  const rolling = s.flipActive;
  interpret(s, action);
  if (s.airAct !== before || s.flaps !== flaps || s.flipActive !== rolling)
    steerMove(s, 'air', action, s.time);
}

/** A queued turn has to travel a full revolution like any other trick.
 * Only a physical press can reserve the next seat. */
export function unwind(s: GameState) {
  if (!s.airAct?.queued) return;
  s.airAct = { ...s.airAct, queued: false };
  startFlip(s);
}
