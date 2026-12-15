// Run with node --import tsx scripts/profile-crash.mjs. Fixed inputs, no
// graphics: isolate WASM, snapshot creation, and the result screen's copy.
import { serialize } from 'node:v8';
import { CrashWorld, initPhysics } from '../lib/game/crash.ts';
import { modifiers, WORLDS } from '../lib/game/content.ts';
import { createGame, STEP } from '../lib/game/simulation.ts';
import { buildRecording } from '../lib/game/session/session-view.ts';
import { profileState, runArcade } from './profile-harness.js';

// The opt-in profile uses the same fixture and equipment switches as the
// renderer. Retain every event tick and final settle frame for replay.
const arcade = process.env.HOOF_PROFILE_ARCADE === '1';
const fiery = process.env.HOOF_PROFILE_FIRE === '1';

function recordEvents(recording, events, time) {
  for (const event of events) recording.push({ ...event, time });
}

function arcadeIncident(world) {
  const state = profileState({ createGame }, { modifiers }, world, fiery);
  const frames = [];
  const recordedEvents = [];
  const timings = runArcade(CrashWorld, state, (tick, wreck, events) => {
    const time = wreck.time;
    recordEvents(recordedEvents, events, time);
    if (tick % 4 === 0 || wreck.settled || events.length)
      frames.push({
        ...state,
        phase: 'landing',
        phaseTime: time,
        sceneTime: time,
      });
  });
  return encode(state, frames, recordedEvents, timings);
}

function incident(world) {
  if (arcade) return arcadeIncident(world);
  const equipment = ['confetti', 'wings', 'magnet', 'beans', 'dynamite'];
  const state = {
    ...createGame(),
    world,
    phase: 'landing',
    equipment,
    ability: 'dynamite',
    mod: modifiers(equipment, world),
    seed: 31,
    boss: true,
    launched: true,
    landing: 'cartwheel',
    x: 4120,
    impactX: 4120,
    impactSpeed: 900,
    vx: 720,
    vy: 600,
  };
  const crash = new CrashWorld(state);
  const frames = [];
  const recordedEvents = [];
  let snapshotMs = 0;
  const start = performance.now();
  try {
    for (let tick = 1; tick <= 1680; tick++) {
      if (tick === 90 || tick === 260 || tick === 520) crash.action('primary');
      if (tick === 310) crash.action('secondary');
      crash.step(STEP);
      const before = performance.now();
      const wreck = crash.snapshot();
      snapshotMs += performance.now() - before;
      const events = crash.drain();
      recordEvents(recordedEvents, events, tick * STEP);
      if (!events.length && tick % 4 !== 0) continue;
      frames.push({
        ...state,
        time: tick * STEP,
        sceneTime: tick * STEP,
        wreck,
      });
    }
  } finally {
    crash.dispose();
  }
  const stepMs = performance.now() - start - snapshotMs;
  return encode(state, frames, recordedEvents, { stepMs, snapshotMs });
}

function encode(state, frames, recordedEvents, timings) {
  const end = performance.now();
  const recording = buildRecording({
    frames,
    recordedEvents,
    state,
    renderer: { hat: 'helmet', ponyId: 'buttercup' },
  });
  const copyMs = performance.now() - end;
  const final = frames.at(-1).wreck;
  return {
    world: state.world,
    ...timings,
    copyMs,
    bytes: serialize(recording).byteLength,
    frames: frames.length,
    events: recordedEvents.length,
    bodies: final.bodies.length,
    havoc: final.havoc,
    focus: final.focusX,
  };
}

function median(samples) {
  return samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
}

function measure(world) {
  const rows = Array.from({ length: 5 }, () => incident(world));
  const result = rows[0];
  for (const field of ['stepMs', 'snapshotMs', 'copyMs'])
    result[field] = +median(rows.map((row) => row[field])).toFixed(2);
  return result;
}

await initPhysics();
incident('farm');
const rows = WORLDS.map(({ id }) => measure(id));
const totals = {};
for (const field of ['stepMs', 'snapshotMs', 'copyMs', 'bytes', 'frames'])
  totals[field] = +rows.reduce((sum, row) => sum + row[field], 0).toFixed(2);
console.log(JSON.stringify({ rows, totals }, null, 2));
