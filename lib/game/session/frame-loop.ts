import type { PlayInput } from './model';
import {
  applyImpactFreeze,
  paceFor,
  sceneRate,
  stampScore,
} from '../data/motion-clock';
import { timing } from './action-time';
import { inMotion } from './motion';
import { gallop, ride } from './gallop';
import { recordPose } from './capture';
import {
  applyCrashFrame,
  type GameState,
  type Control,
  STEP,
} from '../simulation';
import { trackCrashDistance } from '../game-state';
import { focusX } from '../crash/frame';
import { checkpointMiss, completeRound } from './session-progress';
import type { GameSession } from './session-view';

/** Retained events beyond this count are dropped from the oldest end. */
const EVENT_LIMIT = 1500;

/**
 * Delivers the tick's simulation and physics events to audio, effects and the
 * incident recording, and reports whether anything happened.
 *
 * Each event is stamped with the recording clock rather than the wall clock,
 * so a replay can re-fire it at the same moment. A freeze request only lands
 * during a reactive landing, where the hit stop is legible.
 */
export function drainEvents(c: GameSession) {
  const events = c.state.events;
  const impacts = c.crash?.drain();
  if (!events.length && !impacts?.length) return false;
  c.state.events = [];
  if (impacts?.length) events.push(...impacts);
  // A pile-up can emit scores of crunches. Let visual effects collect
  // until the next paint. Presses and the final strike still bypass it.
  if (!inMotion(c.state)) c.pictureTime = undefined;
  for (const e of events) {
    const renderer = c.renderer;
    const recorded = renderer.captureEvent(e, c.state);
    recorded.time = c.recordTime;
    applyImpactFreeze(c.state, e.freeze);
    c.audio.event(recorded);
    renderer.event(recorded);
    c.recordedEvents.push(recorded);
  }
  if (c.recordedEvents.length > EVENT_LIMIT)
    c.recordedEvents.splice(0, c.recordedEvents.length - EVENT_LIMIT);
  return true;
}

/**
 * HUD teardown precedes layout. The final pose is already on the canvas, so
 * wait for the arena's measured bounds. Refit that still before paint while
 * CSS owns the size of its absolutely positioned canvas. Live and detached
 * views resize outside observer delivery, as does the first cut from replay.
 */
export function layoutChanged(c: GameSession, source: 'hud' | 'arena') {
  const still =
    c.canvas.parentElement &&
    !c.hud &&
    c.screen === 'results' &&
    c.pictureTime === c.state.time;
  if (still && source === 'hud') return;
  c.resizePending = true;
  if (
    still &&
    c.graphics?.ready &&
    !c.graphicsLost &&
    !c.exporting &&
    !c.disposed
  ) {
    syncViewport(c);
    presentStill(c);
  }
}

/** Matches the drawing buffer and the HUD insets to the current layout. */
function syncViewport(c: GameSession) {
  c.resizePending = false;
  c.pictureTime = undefined;
  const canvasTop = c.renderer.canvas.getBoundingClientRect().top;
  c.renderer.hudInset = Math.max(
    80,
    (c.hud?.getBoundingClientRect().bottom ?? canvasTop) - canvasTop + 12,
  );
  c.renderer.resize(
    undefined,
    undefined,
    c.caption?.getBoundingClientRect().height ?? 0,
  );
}

/** The renderer, HUD and recordings only see complete immutable poses.
 * A hit stop can reuse the same picture across several recording ticks. */
function sampleCrash({ state, crash }: GameSession, needsPose = true) {
  if (
    !crash ||
    state.phase !== 'landing' ||
    crash.elapsed === state.wreck?.time
  )
    return;
  if (
    !needsPose &&
    !state.events.length &&
    !state.failed &&
    state.wreck &&
    !crash.needsFrame(state.wreck)
  )
    return;
  applyCrashFrame(state, crash.snapshot());
}

/** The solver runs at 120 Hz. Silent intermediate ticks only need to
 * count the distance peak. A missed launch also reads the last stomp's
 * exact time on the next tick, so always sample its short crash. */
function stepCrash(c: GameSession, scheduled: boolean) {
  const { state } = c;
  if (state.phase !== 'landing' || !state.reactive) return;
  if (!c.physics) throw new Error('Collision engine was not prepared.');
  if (!c.crash) {
    checkpointMiss(c);
    c.crash = new c.physics(state);
    if (c.crash.rolling) c.motion.contact(c.crash.snapshot());
  }
  if (state.time > c.previousSimTime) {
    // Only when another step follows can we know a pose went unseen.
    // Count its peak just before Rapier overwrites it.
    if (state.wreck && c.crash.elapsed !== state.wreck.time)
      trackCrashDistance(state, focusX(c.crash));
    c.crash.step(STEP);
  }
  sampleCrash(c, scheduled);
}

/**
 * Runs one fixed simulation step: galloping, physics, events and recording.
 *
 * Frames are sampled every fourth tick, plus any tick that produced an event,
 * starting with ignition, a committed jump or the first crash.
 */
function stepSimulation(c: GameSession, wallStep: number) {
  const scheduled = (c.recordTick + 1) % 4 === 0;
  gallop(c);
  stepCrash(c, scheduled);
  c.previousSimTime = c.state.time;
  c.recordTime += wallStep;
  stampScore(c.state, c.recordTime);
  const beat = drainEvents(c);
  c.recordTick++;
  if (beat || scheduled) recordPose(c);
}

/** Advance the playback clock once and share the same sample with the HUD. */
function playbackFrame(c: GameSession, dt: number) {
  if (!c.playback) return c.state;
  if (!c.state.paused)
    c.playback.advance(dt, (event) => {
      c.audio.event(event);
      c.renderer.event(event);
    });
  return c.playback.sample;
}

// Publish GO once. While the player reads the pads, only the painted
// horse and music move. A queued RUN must still reach gallop on its tick.
function waiting(c: GameSession) {
  const s = c.state;
  return (
    s.phase === 'runup' &&
    s.firstRun === 'waiting' &&
    !s.runOnGo &&
    !s.special?.pending &&
    c.ready &&
    !c.playback &&
    !s.hitStop &&
    !s.events.length
  );
}

function publishFrame(c: GameSession, now: number, changed: boolean) {
  if (!changed && (waiting(c) || now - c.lastPublish < 66)) return;
  c.publish();
  c.lastPublish = now;
}

function paintCurrent(
  c: GameSession,
  render: GameState,
  dt: number,
  cue = false,
) {
  // A hit stop or a refresh between fixed ticks can leave the exact previous
  // picture on screen. Audio, input, capture and HUD clocks still run. Replay
  // has its own interpolated clock, even while the live clock is stopped.
  const moving = !c.playback && inMotion(render);
  if (!c.playback && !moving && c.pictureTime === c.state.time) return;
  const span = c.renderer.budget.presentation(
    c.state.paused ? 0 : dt,
    cue || c.pictureTime === undefined || waiting(c),
    moving,
  );
  if (span === undefined) return;
  const pose = c.playback ? render : c.motion.view(render, c.clock.remainder);
  c.renderer.draw(pose, span, pose.time);
  if (
    !c.state.paused &&
    c.screen === 'game' &&
    (render.contentVersion ?? 0) >= 9 &&
    c.renderer.initialized
  )
    c.renderer.streamCompany(true);
  c.pictureTime = c.state.time;
}

/**
 * Steps the simulation for `dt` seconds, then draws and presents the frame.
 *
 * A replaying session draws a recorded frame instead of the live state, and a
 * paused one is drawn with a zero delta so nothing animates under it.
 */
function presentFrame(c: GameSession, now: number, dt: number) {
  c.fps = c.fps * 0.95 + (1 / Math.max(0.001, dt)) * 0.05;
  const previous = c.state.phase;
  const cue = timing(c.state);
  if (c.ready && c.state.phase !== 'replay') {
    c.clock.advance(
      c.state,
      dt,
      (step) => stepSimulation(c, step),
      paceFor(c.save),
      c.motion.capture,
    );
    sampleCrash(c);
  }
  if (c.state.phase !== 'replay') drainEvents(c);
  if (c.state.phase === 'results' && previous !== 'results') completeRound(c);
  const render = playbackFrame(c, dt);
  const changed = previous !== c.state.phase || cue !== timing(c.state);
  paintCurrent(c, render, dt, changed);
  if (c.playback?.ended && !c.state.paused) {
    c.skipReplay();
    c.audio.tick(c.state);
    return;
  }
  c.audio.tick(render);
  publishFrame(c, now, changed);
}

function presentStill(c: GameSession) {
  if (c.screen === 'results') paintCurrent(c, c.state, 0);
}

// Let the initial count and pad transition finish at native cadence.
const GO_MS = 350;
// Ask just before the third refresh of a 60 Hz panel. The eventual paint
// still belongs to the browser's animation frame on every display.
const IDLE_MS = 46;

function settled(c: GameSession) {
  return waiting(c) && !c.state.paused && c.last - c.lastPublish >= GO_MS;
}

// Waiting is the sole runup pose with a constant pace, no displacement,
// no events and no recording. Fold whole ticks together and let the real
// clock keep its fraction, including a possible carry into the next step.
function waitAtStart(c: GameSession, dt: number, rate = sceneRate(c.state)) {
  const s = c.state;
  const span = STEP / rate;
  const whole = Math.floor(dt / span);
  let ticks = whole;
  s.time += whole * STEP;
  c.clock.advance(s, dt - whole * span, () => ticks++, sceneRate);
  c.previousSimTime = s.time;
  c.recordTick += ticks;
  c.recordTime += ticks * span;
  stampScore(s, c.recordTime);
}

// A direct frame driver or early wake can call before the next pose is
// due. Accrue the clock, but redraw early only for an invalidated picture.
function presentWaiting(c: GameSession, dt: number) {
  const rate = sceneRate(c.state);
  waitAtStart(c, dt, rate);
  const age =
    c.pictureTime === undefined
      ? undefined
      : (c.state.time - c.pictureTime) / rate;
  if (age !== undefined && age + STEP / rate < IDLE_MS / 1000) return;
  paintCurrent(c, c.state, age ?? dt);
  c.audio.tick(c.state);
}

// The gesture timestamp can be newer than the current callback's vsync.
function elapsedSeconds(c: GameSession, now: number) {
  const elapsed = c.last ? Math.max(0, (now - c.last) / 1000) : 1 / 60;
  c.last = Math.max(c.last, now);
  return elapsed;
}

/** A press may arrive between idle pictures. Stamp its tap or jump at the
 * gesture and never charge the preceding wait to the first moving stride. */
export function finishWaiting(c: GameSession) {
  if (!settled(c) || c.exporting) return;
  const now = performance.now();
  if (now > c.last) waitAtStart(c, Math.min(0.1, elapsedSeconds(c, now)));
}

/** Resume from the handoff, even if no paint ran under the other driver.
 * A same-turn handoff can still invalidate a stationary pose between ticks. */
export function setExternalClock(c: GameSession, active: boolean) {
  if (c.exporting && !active && c.last) c.last = performance.now();
  c.exporting = active;
  c.pictureTime = undefined;
}

function needsFrame(c: GameSession) {
  if (c.raf || c.disposed || c.graphicsLost || !c.graphics?.ready) return false;
  return (
    c.resizePending ||
    (!c.exporting && (c.screen === 'game' || c.screen === 'results'))
  );
}

/** Menus request only explicit invalidations. Once GO has settled, a
 * cancellable timer yields display refreshes between poses of the idle paw. */
export function scheduleFrame(
  c: GameSession,
  draw: FrameRequestCallback,
  defer = false,
) {
  // Resume can beat the paused paint. Drop the timestamp even if a frame
  // is already queued, or hidden time can carry a runner past the post.
  if (c.state.paused) c.last = 0;
  if (!needsFrame(c)) return;
  if (defer && settled(c)) {
    const delay = c.last + IDLE_MS - performance.now();
    if (delay > 0) return setTimeout(() => scheduleFrame(c, draw), delay);
  }
  c.raf = requestAnimationFrame(draw);
  return undefined;
}

/**
 * One animation frame, at `now` milliseconds of RAF timestamp.
 *
 * The controller schedules only live play and explicit invalidations. Limit
 * elapsed time after slow frames so the simulation always remains steerable.
 */
export function advanceFrame(c: GameSession, now: number) {
  if (c.disposed) return;
  if (c.graphicsLost) return;
  if (c.resizePending) syncViewport(c);
  if (c.exporting) return;
  if (c.screen !== 'game') return presentStill(c);
  const elapsed = elapsedSeconds(c, now);
  const dt = Math.min(0.1, elapsed);
  if (c.renderer.observeFrame(elapsed, !c.state.paused && !waiting(c)))
    c.pictureTime = undefined;
  if (settled(c)) return presentWaiting(c, dt);
  if (!c.state.paused || c.pictureTime !== c.state.time)
    presentFrame(c, now, dt);
}

/** Sample a control exactly once, even if it arrived between two ticks. */
export function pressControl(
  c: GameSession,
  action: Control,
  source: PlayInput,
) {
  finishWaiting(c);
  c.pictureTime = undefined;
  void c.audio.unlock();
  if (c.state.phase === 'landing' && c.crash) {
    c.crash.action(action);
    applyCrashFrame(c.state, c.crash.snapshot());
  } else ride(c, action, source);
  drainEvents(c);
  recordPose(c);
  c.publish();
}
