import { sceneRate } from '../data/motion-clock';
import { timing } from './action-time';
import { gallop } from './gallop';
import { recordPose } from './capture';
import { applyCrashFrame, type GameState, STEP } from '../simulation';
import { recordPerkEvent } from '../effects/motion/perk-motion';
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
  const events = [...c.state.events, ...(c.crash?.drain() ?? [])];
  c.state.events = [];
  if (events.length) c.pictureTime = undefined;
  for (const e of events) {
    const recorded = {
      ...recordPerkEvent(e, c.state),
      time: c.recordTime,
    };
    // Keep the live meter on beat, even during several simultaneous crashes.
    if (
      e.freeze &&
      c.state.reactive &&
      c.state.phase === 'landing' &&
      c.state.wreck?.show?.bank?.state !== 'live'
    )
      c.state.hitStop = Math.max(c.state.hitStop, e.freeze);
    c.audio.event(recorded);
    c.renderer.event(recorded);
    c.recordedEvents.push(recorded);
  }
  if (c.recordedEvents.length > EVENT_LIMIT)
    c.recordedEvents.splice(0, c.recordedEvents.length - EVENT_LIMIT);
  return events.length > 0;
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

/** Advances the ragdoll world and folds its pose back into the game state. */
function stepCrash(c: GameSession) {
  if (c.state.phase !== 'landing' || !c.state.reactive) return;
  if (!c.physics) throw new Error('Collision engine was not prepared.');
  if (!c.crash) {
    checkpointMiss(c);
    c.crash = new c.physics(c.state);
  }
  if (c.state.time > c.previousSimTime) c.crash.step(STEP);
  applyCrashFrame(c.state, c.crash.snapshot());
}

/**
 * Runs one fixed simulation step: galloping, physics, events and recording.
 *
 * Frames are sampled every fourth tick, plus any tick that produced an event,
 * starting with ignition, a committed jump or the first crash.
 */
function stepSimulation(c: GameSession, wallStep: number) {
  gallop(c);
  stepCrash(c);
  c.previousSimTime = c.state.time;
  c.recordTime += wallStep;
  const beat = drainEvents(c);
  c.recordTick++;
  if (beat || c.recordTick % 4 === 0) recordPose(c);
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

function publishFrame(c: GameSession, now: number, changed: boolean) {
  if (!changed && now - c.lastPublish < 66) return;
  c.publish();
  c.lastPublish = now;
}

function paintCurrent(c: GameSession, render: GameState, dt: number) {
  // A hit stop or a refresh between fixed ticks can leave the exact previous
  // picture on screen. Audio, input, capture and HUD clocks still run. Replay
  // has its own interpolated clock and always presents its current sample.
  if (c.playback || c.pictureTime !== c.state.time) {
    c.renderer.draw(render, c.state.paused ? 0 : dt, render.time);
    if (!c.state.paused && c.screen === 'game' && (render.contentVersion ?? 0) >= 9 && c.renderer.initialized)
      c.renderer.streamCompany(true);
    c.pictureTime = c.state.time;
  }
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
    const rate = c.state.hitStop > 0 ? 1 : sceneRate(c.state);
    c.clock.advance(c.state, dt * rate, () => stepSimulation(c, STEP / rate));
  }
  if (c.state.phase !== 'replay') drainEvents(c);
  if (c.state.phase === 'results' && previous !== 'results') completeRound(c);
  const render = playbackFrame(c, dt);
  paintCurrent(c, render, dt);
  if (c.playback?.ended && !c.state.paused) {
    c.skipReplay();
    c.audio.tick(c.state);
    return;
  }
  c.audio.tick(render);
  publishFrame(c, now, previous !== c.state.phase || cue !== timing(c.state));
}

function presentStill(c: GameSession) {
  if (c.screen === 'results') paintCurrent(c, c.state, 0);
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
  const elapsed = c.last ? (now - c.last) / 1000 : 1 / 60;
  const dt = Math.min(0.1, elapsed);
  c.last = now;
  if (c.renderer.observeFrame(elapsed, !c.state.paused))
    c.pictureTime = undefined;
  if (!c.state.paused || c.pictureTime !== c.state.time)
    presentFrame(c, now, dt);
}
