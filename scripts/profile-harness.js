// Browser-side half of the renderer profile. `scripts/profile-renderer.mjs`
// drives Playwright; this module is imported by the page from the Vite dev
// server so that each measurement step is a module-level function rather than
// one long serialized callback.

import { RINGS } from '../lib/game/catalogue/encores/banking.ts';
import { casting } from '../lib/game/acts/casting.ts';
import { heapSize, landingInput } from './bench/landing.js';
import * as gates from '../lib/game/catalogue/crew.ts';
import { INCIDENT_WINDOW } from '../lib/game/catalogue/escalation.ts';
import { STEP, applyCrashFrame } from '../lib/game/game-state.ts';

const TICKS = 1680;
const PRIMARY_ACTION_TICKS = [90, 260, 520];
const SECONDARY_ACTION_TICK = 310;
// The first frames pay for shader and texture upload, so they are not timed.
const WARMUP_FRAMES = 30;
const WINDOW_FRAMES = 120;
const SETTLED_FRAMES = 180;
// The cues worth timing individually: each one lights a new effect pipeline.
const ONSET_CUES = ['ignite', 'nuclear', 'boss'];

/** Builds the landing state the profile replays. */
export function profileState(sim, content, world, fiery) {
  const equipment = fiery
    ? ['beans', 'confetti', 'dynamite']
    : ['magnet', 'blackhole'];
  const state = sim.createGame();
  Object.assign(state, {
    phase: 'landing',
    launched: true,
    world,
    x: 4120,
    impactX: 4120,
    vx: 720,
    vy: 600,
    impactSpeed: 900,
    impactRotation: 0.3,
    landing: 'cartwheel',
    seed: 31,
    disaster: 0,
    boss: true,
    reactive: true,
    equipment,
    ability: fiery ? 'dynamite' : 'blackhole',
    mod: content.modifiers(equipment, world),
  });
  return state;
}

function arcadeSummary(state, wreck, peaks) {
  const { calls, perfect, bounces, volunteers, stomp } = wreck.show;
  const summary = {
    ability: state.ability,
    crew: state.crew.team.length,
    stampedes: state.crew.team.filter((ticket) => ticket.stampede).length,
    calls,
    boosts: wreck.show.bank?.boosts?.length,
    links: wreck.show.link?.total,
    perfect,
    bounces,
    volunteers,
    bossHits: wreck.bossHits,
    stompAt: stomp?.at,
    strikeAt: stomp?.strike?.at,
    strikePoints: stomp?.strike?.points,
    settled: wreck.settled,
    seconds: wreck.time,
    ...peaks,
  };
  if (
    !summary.settled ||
    !summary.strikePoints ||
    perfect !== RINGS.count ||
    !summary.boosts ||
    !summary.links ||
    calls !== summary.crew + volunteers
  )
    throw new Error(state.world + ' incomplete: ' + JSON.stringify(summary));
  return summary;
}

/** Shared Node/browser fixture. A complete incident ends at the real settle
 * tick, with the recording window bounding a broken settle condition. */
export function runArcade(CrashWorld, state, visit) {
  let crew = gates.boardingOrder(state.world, state.seed);
  for (let i = 0; i < crew.order.length; i++)
    crew = gates.passGate(crew, gates.untilGate(i, 0), true, 0.5);
  Object.assign(state, {
    crew,
    speed: 300,
    quality: 0.95,
    bill: casting(state.seed, 0),
  });
  const crash = new CrashWorld(state);
  const peaks = { peakBodies: 0, peakCues: 0 };
  let snapshotMs = 0;
  try {
    let wreck = crash.snapshot();
    const start = performance.now();
    for (let tick = 1; tick <= INCIDENT_WINDOW / STEP; tick++) {
      const press = landingInput(wreck);
      if (press) crash.action(press);
      crash.step(STEP);
      const before = performance.now();
      wreck = crash.snapshot();
      snapshotMs += performance.now() - before;
      if (wreck.show.stomp) peaks.heap ??= heapSize(wreck);
      peaks.peakBodies = Math.max(peaks.peakBodies, wreck.bodies.length);
      peaks.peakCues = Math.max(peaks.peakCues, wreck.carnage.cues.length);
      state.time = state.phaseTime = wreck.time;
      applyCrashFrame(state, wreck);
      visit(tick, wreck, crash.drain());
      if (wreck.settled) break;
    }
    const stepMs = performance.now() - start - snapshotMs;
    return { stepMs, snapshotMs, arcade: arcadeSummary(state, wreck, peaks) };
  } finally {
    crash.dispose();
  }
}

function recordArcade(physics, state) {
  const snapshots = [];
  let events = [];
  const { arcade } = runArcade(
    physics.CrashWorld,
    state,
    (tick, wreck, emitted) => {
      events.push(...emitted);
      if (tick % 2 && !wreck.settled) return;
      snapshots.push({ state: { ...state }, events });
      events = [];
    },
  );
  return { snapshots, arcade };
}

/** Replays the crash physics once, capturing a snapshot every other tick. */
function recordSnapshots(physics, state) {
  const crash = new physics.CrashWorld(state);
  const snapshots = [];
  let events = [];
  for (let tick = 0; tick < TICKS; tick++) {
    if (PRIMARY_ACTION_TICKS.includes(tick)) crash.action('primary');
    if (tick === SECONDARY_ACTION_TICK) crash.action('secondary');
    crash.step(1 / 120);
    events.push(...crash.drain());
    if (tick % 2 !== 0) continue;
    snapshots.push({
      state: { ...state, time: tick / 120, wreck: crash.snapshot() },
      events,
    });
    events = [];
  }
  crash.dispose();
  return snapshots;
}

/** Reads the unmasked GPU string when the debug extension is available. */
function gpuName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
}

/** Fresh accumulators for one resolution pass. */
function newRun(renderer) {
  return {
    intervals: [],
    costs: [],
    windows: [],
    transitions: [],
    effectOnsets: [],
    seenCues: new Set(),
    maxDraw: { ms: 0, frame: 0, sceneTime: 0 },
    last: 0,
    currentScale: renderer.app.renderer.resolution,
  };
}

/** Records a resolution change the adaptive budget made mid-replay. */
function noteResolution(run, scale, frame, sceneTime) {
  if (scale === run.currentScale) return;
  run.transitions.push({ frame, sceneTime, resolution: scale });
  run.currentScale = scale;
}

/** Records the first appearance of each cue that lights a new effect pipeline. */
function noteCues(run, snapshot, frame, drawMs) {
  const sceneTime = snapshot.state.time;
  for (const { kind } of snapshot.state.wreck.carnage?.cues ?? []) {
    if (run.seenCues.has(kind)) continue;
    run.seenCues.add(kind);
    if (!ONSET_CUES.includes(kind)) continue;
    run.effectOnsets.push({ kind, frame, sceneTime, drawMs });
  }
}

// Visibility counters and first appearances come after the timed draw.
// Boss cam depends on the actual shot, not just whether a call had a boss.
function noteArcade(run, r, snapshot, frame, drawMs) {
  const { show } = snapshot.state.wreck;
  const sceneTime = snapshot.state.time;
  const onset = (kind) => {
    if (run.seenCues.has(kind)) return;
    run.seenCues.add(kind);
    run.effectOnsets.push({ kind, frame, sceneTime, drawMs });
  };
  if (show.calls) onset('delivery');
  if (show.lastCall?.stampede) onset('stampede');
  if (show.bounces) onset('rebound');
  if (show.volunteers) onset('volunteer');
  run.arcade.markerFrames += Number(r.playerLabel.visible);
  if (r.cast.boss.view.visible) {
    run.arcade.bossCamFrames++;
    onset('boss-cam');
  }
  if (r.cast.finish.view.visible) {
    run.arcade.stompFrames++;
    onset('stomp');
    if (r.cast.finish.award.visible) onset('strike');
  }
}

// Sample infrequently, outside draw. Count bodies entirely beyond the viewport
// even allowing for arbitrary rotation around their recorded centres.
function workload(r, wreck) {
  const outside = wreck.bodies.filter((b) => {
    const radius = 0.5 * r.zoom * Math.hypot(b.w, b.h);
    const x = r.world.x + r.zoom * b.x,
      y = r.world.y + r.zoom * b.y;
    return x < -radius || x > r.w + radius || y < -radius || y > r.h + radius;
  });
  return {
    bodies: wreck.bodies.length,
    offscreenBodies: outside.length,
    visibleBodies: [...r.bodySprites.values()].filter(
      (sprite) => sprite.visible,
    ).length,
    visibleProps: r.courseProps.filter((p) => p.visible).length,
    trackOps: r.track.context.instructions.length,
    shadowOps: r.shadow.context.instructions.length,
    spray: r.carnageEffects.spray.stats(),
  };
}

/** Summarises the last window of frames so a mid-replay slowdown stays visible. */
function noteWindow(run, renderer, snapshot, scale) {
  const samples = run.intervals.slice(-WINDOW_FRAMES);
  run.windows.push({
    sceneTime: snapshot.state.time,
    fps: (samples.length * 1000) / samples.reduce((a, b) => a + b, 0),
    resolution: scale,
    density: renderer.budget.density,
    cues: snapshot.state.wreck.carnage?.cues.length,
    sprites: renderer.carnageEffects.stats().visibleSprites,
    ...(run.arcade && { workload: workload(renderer, snapshot.state.wreck) }),
  });
}

/** Draws one recorded frame and folds its cost into the run. */
function drawFrame(run, renderer, snapshots, frame, now, resolution) {
  const snapshot = snapshots[frame];
  const elapsed = frame ? (now - run.last) / 1000 : 1 / 60;
  if (frame > WARMUP_FRAMES) run.intervals.push(now - run.last);
  run.last = now;
  const before = performance.now();
  if (resolution === 'auto') renderer.observeFrame(elapsed, true);
  const scale = renderer.app.renderer.resolution;
  noteResolution(run, scale, frame, snapshot.state.time);
  for (const event of snapshot.events) renderer.event(event);
  renderer.draw(snapshot.state, 1 / 60, snapshot.state.time);
  const cost = performance.now() - before;
  if (frame > WARMUP_FRAMES) run.costs.push(cost);
  if (cost > run.maxDraw.ms) {
    run.maxDraw = { ms: cost, frame, sceneTime: snapshot.state.time };
  }
  noteCues(run, snapshot, frame, cost);
  if (run.arcade) noteArcade(run, renderer, snapshot, frame, cost);
  if (frame > 0 && frame % WINDOW_FRAMES === 0) {
    noteWindow(run, renderer, snapshot, scale);
  }
}

/** Replays every snapshot at native RAF, resolving once the last frame is drawn. */
function replay(run, renderer, snapshots, resolution) {
  return new Promise((resolve, reject) => {
    let frame = 0;
    const step = (now) => {
      try {
        drawFrame(run, renderer, snapshots, frame, now, resolution);
        if (++frame < snapshots.length) requestAnimationFrame(step);
        else resolve();
      } catch (error) {
        reject(error);
      }
    };
    requestAnimationFrame(step);
  });
}

/** Runs one resolution pass and returns its summary row. */
async function measureResolution(options) {
  const { renderer, snapshots, resolution, world, cpuRate, gpu } = options;
  renderer.reset();
  renderer.app.renderer.resize(
    renderer.w,
    renderer.h,
    resolution === 'auto' ? 2 : resolution,
  );
  const run = newRun(renderer);
  if (options.arcade)
    run.arcade = {
      ...options.arcade,
      viewport: [renderer.w, renderer.h],
      displayedFrames: snapshots.length,
      markerFrames: 0,
      bossCamFrames: 0,
      stompFrames: 0,
    };
  await replay(run, renderer, snapshots, resolution);
  const settled = run.intervals.slice(-SETTLED_FRAMES);
  run.costs.sort((a, b) => a - b);
  run.intervals.sort((a, b) => a - b);
  return {
    world,
    cpuRate,
    gpu,
    ...(run.arcade && { arcade: run.arcade }),
    maxDraw: run.maxDraw,
    effectOnsets: run.effectOnsets,
    ignitionCues: snapshots
      .at(-1)
      .state.wreck.carnage.cues.filter((c) => c.kind === 'ignite').length,
    resolution,
    windows: run.windows,
    transitions: run.transitions,
    endingResolution: renderer.app.renderer.resolution,
    settledFps: (settled.length * 1000) / settled.reduce((a, b) => a + b, 0),
    frames: run.intervals.length,
    fps:
      (run.intervals.length * 1000) / run.intervals.reduce((a, b) => a + b, 0),
    p95IntervalMs: run.intervals[Math.floor(run.intervals.length * 0.95)],
    p95DrawMs: run.costs[Math.floor(run.costs.length * 0.95)],
    meanDrawMs: run.costs.reduce((a, b) => a + b, 0) / run.costs.length,
    buffer: [renderer.canvas.width, renderer.canvas.height],
  };
}

/** Records one incident and profiles the renderer at each requested resolution. */
export async function profile(options) {
  const { adaptiveOnly, fiery, cpuRate, world, arcade } = options;
  const c = window.__hoof;
  // Indirect paths keep these as runtime imports the dev server resolves,
  // rather than specifiers a bundler would try to rewrite.
  const simPath = '/lib/game/simulation.ts';
  const physicsPath = '/lib/game/crash.ts';
  const contentPath = '/lib/game/content.ts';
  const sim = await import(simPath);
  const physics = await import(physicsPath);
  const content = await import(contentPath);
  if (!content.WORLDS.some((candidate) => candidate.id === world)) {
    throw new Error(`Unknown profile world: ${world}`);
  }
  const state = profileState(sim, content, world, fiery);
  if (arcade) state.bill = casting(state.seed, 0);
  await c.renderer.prepareLevel(
    world,
    'buttercup',
    undefined,
    state.ability,
    undefined,
    state.bill,
    state.equipment,
  );
  if (arcade) await c.renderer.prepareCompany();
  const incident = arcade
    ? recordArcade(physics, state)
    : { snapshots: recordSnapshots(physics, state) };
  await options.layout?.(incident.snapshots[0].state);
  const gpu = gpuName(c.renderer.app.renderer.gl);
  const summaries = [];
  for (const resolution of adaptiveOnly ? ['auto'] : [2, 1.5, 1, 'auto']) {
    summaries.push(
      await measureResolution({
        renderer: c.renderer,
        ...incident,
        resolution,
        world,
        cpuRate,
        gpu,
      }),
    );
  }
  return summaries;
}
