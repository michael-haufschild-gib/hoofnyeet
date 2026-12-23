import { crossing, toe } from './acts/crossing';
import { spraySound } from './audio/mix/runway';
import { beforeMotion, fireSpring, requestSpecial } from './special/press';
import { billedMouth } from './acts/mouths';
import { actVault, vaultActive, vaultLaunch } from './acts/vault';
import { FUMBLE_QUALITY, GOLD_QUALITY } from './data/takeoff';
import { forecast } from './weather/forecast';
import { sting } from './equipment/air';
import { boardingOrder } from './catalogue/crew';
import { actFlight } from './acts/freestyle';
import { stepFlight } from './airborne';
import { landingTimeline, replayDuration } from './catalogue/landing-timeline';
import {
  jumpTarget,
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
  type Control,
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
  Control,
  GameEvent,
  GameState,
  Hat,
  LandingId,
  Phase,
} from './game-state';

/** A tap or a held Run can book the first stride on a current course. */
export function canQueueRun(s: GameState) {
  return s.phase === 'countdown' && (s.contentVersion ?? 0) >= 10;
}

/** Archived v10 challenges alone allow an airborne RUN to redirect a hop. */
export function canSaveJump(s: GameState) {
  return (
    s.phase === 'approach' &&
    s.launchSpan === undefined &&
    !s.taps &&
    jumpTarget(s).guided
  );
}

// Solve from the hoof's current height, including a RUN added on the
// way down. The impulse changes velocity without restarting the jump.
function guide(s: GameState) {
  const span = TRACK.trampoline - s.x;
  s.launchSpan = span;
  const time = 0.55 + Math.max(0, span - 175) / 1320;
  s.vx = span / time;
  s.vy = (TRACK.surface - s.y) / time - 0.5 * PHYSICS.approachGravity * time;
}

function leap(s: GameState) {
  const cue = jumpTarget(s);
  if (cue.guided && (s.taps || cue.ready)) return guide(s);
  if ((s.contentVersion ?? 0) >= 11 && cue.ready)
    s.launchSpan = TRACK.trampoline - s.x;
  s.vx = s.speed;
  s.vy = PHYSICS.jump;
}

function leaveGate(s: GameState) {
  if (s.runOnGo) delete s.runOnGo;
  // Cue the opening shot exactly once, on the player's first move.
  if (s.firstRun) {
    if (s.startLine) s.startLine = { ...s.startLine, move: s.time };
    delete s.firstRun;
    forecast(s);
  }
}

/** Mashing builds run-up speed; the other control commits to the jump. */
function actRunup(s: GameState, action: Action) {
  if (s.phase === 'countdown') {
    if (action === 'primary') s.runOnGo = true;
    return;
  }
  leaveGate(s);
  if (action === 'primary') {
    s.speed = Math.min(PHYSICS.maxSpeed, s.speed + PHYSICS.tapBoost);
    s.taps++;
    event(s, 'tap');
    if (s.phase === 'approach') {
      s.savedHop = { at: s.phaseTime, vx: s.vx, vy: s.vy };
      guide(s);
    }
    return;
  }
  if (s.phase !== 'runup') return;
  leap(s);
  phase(s, 'approach');
  event(s, 'jump');
}

/**
 * Routes one control press into the current phase: it starts a run from the
 * title or results screen, mashes or commits the jump during the run-up, bucks
 * or bites through the vault, and flaps or rolls in flight. Presses are ignored while paused, and
 * native auto-repeat is ignored. The session repeats held gallops on fixed ticks.
 */
export function act(s: GameState, action: Control, repeated = false) {
  if (s.paused || repeated) return;
  if (action === 'special') return requestSpecial(s);
  if (s.phase === 'title' || s.phase === 'results') {
    if (action === 'primary') startGame(s);
    return;
  }
  playMove(s, action);
}

function playMove(s: GameState, action: Action) {
  if (s.phase === 'runup' || canQueueRun(s) || canSaveJump(s))
    return actRunup(s, action);
  if (vaultActive(s)) return actVault(s, action);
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
    if (s.firstRun && !s.runOnGo) s.startLine = { go: s.time };
    say(s, 'MASH FOR GLORY!', 1.1);
  }
}

function crossRoad(s: GameState, first: number) {
  for (let i = 0; i < 2; i++) {
    const line = crossing(s.seed, i);
    if (first < line && s.x + toe >= line)
      spraySound(s, i === 0 ? 'crossing' : 'skid', line, 0);
  }
}

/** Run-up speed decays unless the player keeps mashing; the trampoline is fatal. */
function stepRunup(s: GameState, dt: number) {
  s.speed = Math.max(PHYSICS.minSpeed, s.speed - PHYSICS.decay * dt);
  s.vx = s.speed;
  const first = s.x + toe;
  s.x += s.vx * dt;
  if ((s.contentVersion ?? 0) >= 11) crossRoad(s, first);
  if (s.x >= TRACK.trampoline - TRACK.width / 2)
    land(s, true, 'THE TRAMPOLINE IS NOT A DOOR.');
}

/** Records a clean trampoline strike, scoring it by distance from centre. */
function landOnTrampoline(s: GameState, crossing: number) {
  delete s.savedHop;
  s.x = crossing;
  s.y = TRACK.surface;
  s.vy = 0;
  const dx = crossing - TRACK.trampoline;
  // Only discard sub-pixel integration noise at the two inclusive edges.
  s.takeoffError =
    (s.contentVersion ?? 0) >= 9 ? Math.round(dx * 1e7) / 1e7 : dx;
  s.quality = Math.max(0, 1 - Math.abs(s.takeoffError) / (TRACK.width / 2));
  phase(s, 'compression');
  spraySound(s, 'bed');
  if ((s.contentVersion ?? 0) >= 9) strikeSound(s);
  say(s, s.quality > 0.68 ? 'ABSOLUTELY BOING-TIFUL!' : 'WE HAVE LIFTOFF!', 2);
}

// What bit her, and a wordless verdict during the compression.
function strikeSound(s: GameState) {
  const { bite } = billedMouth(s.bill);
  if (bite)
    s.events.push({ kind: 'crew', x: s.x, y: s.y, sound: bite, value: 0.8 });
  if (s.quality < GOLD_QUALITY && s.quality > FUMBLE_QUALITY) return;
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

// The swept contact decides the hit. Only a takeoff inside the green
// window gets a tolerance for accumulated roundoff at the exact lip.
function onBed(s: GameState, x: number) {
  const error = Math.abs(x - TRACK.trampoline);
  const timed = (s.contentVersion ?? 0) >= 11 && s.launchSpan !== undefined;
  return error <= TRACK.width / 2 + (timed ? 1e-7 : 0);
}

/** The arc between jumping and hitting the trampoline, or the ground. */
function stepApproach(s: GameState, dt: number) {
  const { x: oldX, y: oldY } = s;
  s.x += s.vx * dt;
  s.y += s.vy * dt + 0.5 * PHYSICS.approachGravity * dt * dt;
  s.vy += PHYSICS.approachGravity * dt;
  if (oldY <= TRACK.surface && s.y >= TRACK.surface && s.vy > 0) {
    const crossing = surfaceX(s, oldX, oldY, dt);
    if (onBed(s, crossing)) landOnTrampoline(s, crossing);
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
  vaultLaunch(s);
  fireSpring(s);
  sting(s);
  s.launched = true;
  delete s.toll;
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
  beforeMotion(s, actRunup);
  s.time += dt;
  // Keep the band and the pony moving, but let the player start the race.
  if (s.firstRun && s.phase === 'runup') return;
  s.phaseTime += dt;
  s.messageTime = Math.max(0, s.messageTime - dt);
  s.flapCooldown = Math.max(0, s.flapCooldown - dt);
  s.flapPose = Math.max(0, s.flapPose - dt);
  const step = PHASE_STEPS[s.phase];
  if (step) {
    step(s, dt);
    if (!s.firstRun) forecast(s);
    return;
  }
  if (s.phase === 'replay' && s.phaseTime >= replayDuration(s.landing))
    phase(s, 'results');
}
// At most STEP's reciprocal in scene speed. Anything above that would
// require more than a second's worth of physics per ordinary display tick.
function tickLength(s: GameState, pace?: (game: GameState) => number) {
  if (!pace || s.hitStop > 0) return STEP;
  const rate = pace(s);
  return rate > 0 && rate <= 1 / STEP ? STEP / rate : STEP;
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
    /** Wall time earned toward the next tick, available only for drawing. */
    get remainder() {
      return Math.max(0, accumulator);
    },
    advance(
      s: GameState,
      seconds: number,
      afterStep?: (wallSeconds: number) => void,
      pace?: (game: GameState) => number,
      beforeStep?: (game: GameState) => void,
    ) {
      // Keep the fraction earned before pause. At 144 Hz that can hold
      // almost a complete physics tick. Paused wall time earns nothing.
      if (s.paused || !Number.isFinite(seconds)) return;
      accumulator += Math.min(0.1, Math.max(0, seconds));
      // Charge each 120 Hz tick in real seconds. Scaling the whole RAF
      // before the clamp used to discard time on slow screens. A change
      // of phase or a freeze can change the cost of the very next tick.
      while (accumulator > 0) {
        const span = tickLength(s, pace);
        if (accumulator + 1e-10 < span) break;
        // Bracket the last individual stride even when a tap changed
        // speed midway through the refresh. No tick keeps the same pair.
        beforeStep?.(s);
        stepGame(s);
        afterStep?.(span);
        accumulator -= span;
      }
    },
    reset() {
      accumulator = 0;
    },
  };
}
