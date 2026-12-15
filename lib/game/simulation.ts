import { GOLD_QUALITY } from './catalogue/encores/runway';
import { launchStunt } from './equipment/stunts';
import { popBubble } from './acts/shampoo';
import { forecast } from './weather/forecast';
import { sting, sneeze } from './equipment/air';
import { flingPants, loadWaistband } from './crew/rally';
import { dip } from './crew/mackerel';
import { airHorn, commitRoll } from './crew/flight';
import { boardingOrder } from './catalogue/crew';
import { stepFlight } from './airborne';
import { landingTimeline, replayDuration } from './catalogue/landing-timeline';
import { beginTrick, embellishTrick } from './routine';
import {
  event,
  land,
  phase,
  startGame,
  trampolineDip,
  PHYSICS,
  say,
  STEP,
  TRACK,
  type Action,
  type GameState,
  type Phase,
} from './game-state';

export {
  applyCrashFrame,
  chooseLanding,
  createGame,
  inJetstream,
  jumpTarget,
  land,
  LANDINGS,
  PHYSICS,
  RINGS,
  say,
  startGame,
  STEP,
  TRACK,
  trampolineDip,
} from './game-state';
export type {
  Action,
  GameEvent,
  GameState,
  Hat,
  LandingId,
  Phase,
} from './game-state';

/** Mashing builds run-up speed; the other control commits to the jump. */
function actRunup(s: GameState, action: Action) {
  if (action === 'primary') {
    s.speed = Math.min(PHYSICS.maxSpeed, s.speed + PHYSICS.tapBoost);
    s.taps++;
    event(s, 'tap');
    return;
  }
  s.vx = s.speed;
  s.vy = PHYSICS.jump;
  phase(s, 'approach');
  event(s, 'jump');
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
    ],
  );
  event(s, 'flap');
}

/** Starts a rotation, opening a trick when a routine is being judged. */
function startFlip(s: GameState) {
  commitRoll(s);
  if (s.routine)
    s.routine = beginTrick(s.routine, {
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

/** In flight the primary control flaps and the secondary starts a rotation. */
function actFlight(s: GameState, action: Action) {
  if (action === 'primary' && s.crew?.rally) flingPants(s);
  if (action === 'primary' && s.flaps > 0 && s.flapCooldown <= 0) {
    popBubble(s);
    dip(s);
    flap(s);
    return;
  }
  if (action === 'primary' && !s.flaps && s.flapCooldown <= 0) airHorn(s);
  if (action === 'secondary' && !s.flipActive) startFlip(s);
}

/**
 * Routes one control press into the current phase: it starts a run from the
 * title or results screen, mashes or commits the jump during the run-up, and
 * flaps or opens a rotation in flight. Presses are ignored while paused, and
 * native auto-repeat is ignored. The session repeats held gallops on fixed ticks.
 */
export function act(s: GameState, action: Action, repeated = false) {
  if (s.paused || repeated) return;
  if (s.phase === 'title' || s.phase === 'results') {
    if (action === 'primary') startGame(s);
    return;
  }
  if (s.phase === 'runup') {
    actRunup(s, action);
    return;
  }
  if (s.phase === 'flight') actFlight(s, action);
}

/** Counts the beats in, then releases the pony onto the track. */
function stepCountdown(s: GameState) {
  const beat = Math.max(0, 3 - Math.floor(s.phaseTime / 0.72));
  if (beat !== s.countdownBeat) {
    s.countdownBeat = beat;
    event(s, 'count', beat);
  }
  if (s.phaseTime >= 2.16) {
    phase(s, 'runup');
    say(s, 'MASH FOR GLORY!', 1.1);
  }
}

/** Run-up speed decays unless the player keeps mashing; the trampoline is fatal. */
function stepRunup(s: GameState, dt: number) {
  s.speed = Math.max(PHYSICS.minSpeed, s.speed - PHYSICS.decay * dt);
  s.vx = s.speed;
  s.x += s.vx * dt;
  if (s.x >= TRACK.trampoline - TRACK.width / 2)
    land(s, true, 'THE TRAMPOLINE IS NOT A DOOR.');
}

/** Records a clean trampoline strike, scoring it by distance from centre. */
function landOnTrampoline(s: GameState, crossing: number) {
  s.x = crossing;
  s.y = TRACK.surface;
  s.vy = 0;
  const dx = crossing - TRACK.trampoline;
  // Only discard sub-pixel integration noise at the two inclusive edges.
  s.takeoffError =
    (s.contentVersion ?? 0) >= 9 ? Math.round(dx * 1e7) / 1e7 : dx;
  s.quality = Math.max(0, 1 - Math.abs(s.takeoffError) / (TRACK.width / 2));
  phase(s, 'compression');
  if ((s.contentVersion ?? 0) >= 9) strikeSound(s);
  say(s, s.quality > 0.68 ? 'ABSOLUTELY BOING-TIFUL!' : 'WE HAVE LIFTOFF!', 2);
}

// A wordless verdict during the compression, before the boing.
function strikeSound(s: GameState) {
  if (s.quality < GOLD_QUALITY && s.quality > 0.37) return;
  const sound = s.quality >= GOLD_QUALITY ? 'whoop' : 'fumble';
  s.events.push({ kind: 'crew', x: s.x, y: s.y, sound, value: 0.68 });
}

// Solve the final fraction of a tick on the same parabola as the
// painted star. Linear interpolation used to favour its far edge.
function surfaceX(s: GameState, oldX: number, oldY: number, dt: number) {
  const dy = TRACK.surface - oldY;
  if ((s.contentVersion ?? 0) < 9)
    return oldX + ((s.x - oldX) * dy) / (s.y - oldY);
  const g = PHYSICS.approachGravity;
  const vy = s.vy - g * dt;
  return oldX + (s.vx * (Math.sqrt(vy * vy + 2 * g * dy) - vy)) / g;
}

/** The arc between jumping and hitting the trampoline, or the ground. */
function stepApproach(s: GameState, dt: number) {
  const { x: oldX, y: oldY } = s;
  s.x += s.vx * dt;
  s.y += s.vy * dt + 0.5 * PHYSICS.approachGravity * dt * dt;
  s.vy += PHYSICS.approachGravity * dt;
  if (oldY <= TRACK.surface && s.y >= TRACK.surface && s.vy > 0) {
    const crossing = surfaceX(s, oldX, oldY, dt);
    if (Math.abs(crossing - TRACK.trampoline) <= TRACK.width / 2)
      landOnTrampoline(s, crossing);
  }
  if (s.phase === 'approach' && s.y >= 0 && s.vy > 0)
    land(
      s,
      true,
      s.x < TRACK.trampoline
        ? 'A LITTLE EARLY, CAPTAIN.'
        : 'YOU OVERSHOT THE BOING.',
    );
}

/** The trampoline dips, then converts run-up speed and accuracy into launch. */
function stepCompression(s: GameState) {
  s.y = TRACK.surface + trampolineDip(s);
  if (s.phaseTime < TRACK.compressionTime) return;
  s.y = TRACK.surface;
  s.vx = (180 + s.speed * 1.65 + s.quality * 120) * s.mod.launch;
  s.vy = -(540 + s.speed * 0.65 + s.quality * 270) * PHYSICS.flightLiftScale;
  // The gate layout is pitched for this arc. Carry the full extra energy
  // into ground speed without sailing over the first two delivery rings.
  sting(s);
  s.launched = true;
  s.crew = boardingOrder(s.world, s.seed);
  phase(s, 'flight');
  event(s, 'bounce', s.quality);
}

/** Fires the scripted crunches and ghost beat as the landing animation passes them. */
function stepLandingBeats(s: GameState, dt: number) {
  const timeline = landingTimeline(s.landing);
  for (const at of [timeline.impact, timeline.secondImpact])
    if (s.phaseTime - dt < at && s.phaseTime >= at) {
      event(s, 'crunch');
      s.hitStop = timeline.freeze;
    }
  if (s.phaseTime - dt < timeline.ghost && s.phaseTime >= timeline.ghost)
    event(s, 'ghost');
  if (s.phaseTime >= timeline.end) phase(s, 'results');
}

/** A short miss can still hit a pile of moving props. Wait for the actual
 * strike and keep it visible for at least three frames at 15 Hz. The old
 * 2.2 s timer remains the fallback if there is no physical receipt. */
function finishedMiss(s: GameState) {
  const hit = s.wreck?.show?.stomp?.strike;
  if (!s.jumpMiss || !s.wreck || !hit) return s.phaseTime >= 2.2;
  return s.phaseTime >= 1.25 && s.wreck.time - hit.at >= 0.2;
}

/** A reactive landing is driven by the physics world, not the scripted timeline. */
function stepLanding(s: GameState, dt: number) {
  if (s.reactive) {
    if (s.failed && finishedMiss(s)) phase(s, 'results');
    return;
  }
  stepLandingBeats(s, dt);
}

const PHASE_STEPS: Partial<Record<Phase, (s: GameState, dt: number) => void>> =
  {
    countdown: stepCountdown,
    runup: stepRunup,
    approach: stepApproach,
    compression: stepCompression,
    flight: stepFlight,
    landing: stepLanding,
  };

/**
 * Advances `s` in place by `dt` seconds — one `STEP` unless a caller overrides
 * it — running the clocks, cooldowns and message timer before handing the tick
 * to the current phase. A pending hit-stop consumes the tick without advancing
 * simulation time at all, and a paused run does nothing.
 */
export function stepGame(s: GameState, dt = STEP) {
  if (s.paused) return;
  if (s.hitStop > 0) {
    s.hitStop = Math.max(0, s.hitStop - dt);
    return;
  }
  s.time += dt;
  s.phaseTime += dt;
  s.messageTime = Math.max(0, s.messageTime - dt);
  s.flapCooldown = Math.max(0, s.flapCooldown - dt);
  s.flapPose = Math.max(0, s.flapPose - dt);
  const step = PHASE_STEPS[s.phase];
  if (step) {
    step(s, dt);
    forecast(s);
    return;
  }
  if (s.phase === 'replay' && s.phaseTime >= replayDuration(s.landing))
    phase(s, 'results');
}
/**
 * A fixed-timestep accumulator over `stepGame`. `advance` folds `seconds` of
 * real time — clamped to 0.1 so a backgrounded tab cannot simulate a minute in
 * one frame — into whole `STEP` ticks, calling `afterStep` after each, and
 * banks nothing while paused. `reset` drops the partial tick, which a seek or
 * a new run must do so the next frame does not inherit a stale fraction.
 */
export function createClock() {
  let accumulator = 0;
  return {
    advance(s: GameState, seconds: number, afterStep?: () => void) {
      // Keep the fraction earned before pause. At 144 Hz that can hold
      // almost a complete physics tick. Paused wall time earns nothing.
      if (s.paused) return;
      accumulator += Math.min(0.1, Math.max(0, seconds));
      while (accumulator + 1e-10 >= STEP) {
        stepGame(s);
        afterStep?.();
        accumulator -= STEP;
      }
    },
    reset() {
      accumulator = 0;
    },
  };
}
