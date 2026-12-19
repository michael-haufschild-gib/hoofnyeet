import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { RenderBudget } from '../lib/game/art/render-budget';
import { sceneRate } from '../lib/game/data/motion-clock';
import { flightFace } from '../lib/game/equipment/expressions';
import {
  act,
  createClock,
  createGame,
  STEP,
  TRACK,
} from '../lib/game/simulation';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { arena, reach } from './support/arena';
import { studio } from './support/studio';

// Drive the controller's own animation requests against a deterministic
// display. Only delivery, pixels and the audio device are synthetic.
async function runway(t: TestContext) {
  const { game, draw } = await arena(t);
  const budget = new RenderBudget(2);
  let raf: FrameRequestCallback | undefined;
  let rafs = 0,
    steps = 0,
    active = 0;
  const advance = game.clock.advance.bind(game.clock);
  t.mock.method(
    game.clock,
    'advance',
    (...[s, dt, tick, pace]: Parameters<typeof advance>) =>
      advance(
        s,
        dt,
        (span) => {
          steps++;
          tick?.(span);
        },
        pace,
      ),
  );
  t.mock.method(game.renderer, 'observeFrame', (dt: number, live: boolean) => {
    if (live) active++;
    budget.sample(dt, live);
    return false;
  });
  t.mock.method(
    globalThis,
    'requestAnimationFrame',
    (next: FrameRequestCallback) => {
      assert.equal(raf, undefined, 'two concurrent animation requests');
      raf = next;
      return 1;
    },
  );
  t.mock.method(globalThis, 'cancelAnimationFrame', () => {
    raf = undefined;
  });
  await game.launch();
  reach(game, 'runup');
  assert.equal(game.state.firstRun, 'waiting');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = game.last;
  t.mock.method(performance, 'now', () => now);
  const views = t.mock.method(game.host, 'onView');
  const moods = new Set<ReturnType<typeof flightFace>>();
  draw.mock.mockImplementation((s) => {
    moods.add(flightFace(s));
  });
  const spend = (ms: number) => {
    const before = now;
    now += ms;
    t.mock.timers.tick(Math.floor(now) - Math.floor(before));
  };
  const refresh = (ms: number) => {
    spend(ms);
    const frame = raf;
    raf = undefined;
    if (frame) {
      rafs++;
      frame(now);
    }
  };
  // Keep GO, its camera handoff and the entrance of the pad at full rate.
  for (let i = 0; i < 60; i++) refresh(1000 / 60);
  views.mock.resetCalls();
  draw.mock.resetCalls();
  steps = rafs = active = 0;
  moods.clear();
  budget.resetSampling();
  const counts = () => ({
    rafs,
    steps,
    paints: draw.mock.callCount(),
    views: views.mock.callCount(),
    active,
    density: budget.density,
    resolution: budget.resolution,
  });
  return {
    game,
    draw,
    views,
    moods,
    spend,
    refresh,
    counts,
    now: () => now,
  };
}

for (const hz of [15, 30, 60, 90, 120, 144, 240]) {
  void test(`idle Run at ${hz} Hz keeps the paw and band moving without HUD churn or a quality drop`, async (t) => {
    const { game, moods, refresh, counts, now } = await runway(t);
    const s = game.state;
    const start = now();
    const scene = s.time;
    const film = game.recordTime;
    const rate = sceneRate(s);
    const seconds = 6;
    for (let i = 0; i < seconds * hz; i++) refresh(1000 / hz);
    const totals = counts();
    t.diagnostic(JSON.stringify(totals));
    assert.deepEqual(
      moods,
      new Set([
        'deadpanFace',
        'puffFace',
        'clenchFace',
        'shadesFace',
        'trumpetFace',
      ]),
    );
    assert.equal(s.x, TRACK.start);
    assert.equal(s.phaseTime, 0);
    assert.equal(s.taps, 0);
    assert.equal(game.frames.length, 0);
    assert.ok(Math.abs((now() - start) / 1000 - seconds) < 1e-6);
    assert.ok(Math.abs(s.time - scene - seconds * rate) < 0.125);
    assert.ok(Math.abs(game.recordTime - film - seconds) < 0.078);
    assert.equal(s.filmTime, game.recordTime);
    assert.ok(
      totals.paints >= seconds * 14 && totals.paints <= seconds * 24 + 1,
      'excess idle paints ' + totals.paints,
    );
    assert.ok(
      totals.rafs <= seconds * 24 + 1,
      'excess animation requests ' + totals.rafs,
    );
    assert.ok(
      totals.steps <= totals.rafs,
      'empty physics ticks ' + totals.steps,
    );
    assert.equal(totals.views, 0);
    assert.equal(totals.active, 0);
    assert.equal(totals.density, 1);
    assert.equal(totals.resolution, 2);
  });
}

void test('a touch between idle frames starts exactly one run and never charges waiting time to its first stride', async (t) => {
  const { game, draw, views, refresh, spend, counts } = await runway(t);
  for (let i = 0; i < 12 && !draw.mock.callCount(); i++) refresh(1000 / 120);
  const before = game.recordTime;
  spend(36);
  game.pointerDown('pad-1-primary', 'primary', 'touch');
  const s = game.state;
  const film = game.recordTime;
  const stamp = game.recordedEvents.findLast((e) => e.kind === 'tap')?.time;
  assert.equal(s.taps, 1);
  assert.equal(s.x, TRACK.start);
  assert.equal(views.mock.calls.at(-1)?.arguments[0].game.taps, 1);
  const previous = draw.mock.callCount();
  refresh(1000 / 120);
  assert.equal(draw.mock.callCount(), previous + 1);
  assert.ok(s.x > TRACK.start && s.x < TRACK.start + 2 * STEP * s.speed + 0.1);
  assert.ok(Math.abs(film - before - 0.036) < STEP);
  assert.equal(stamp, film);
  for (let i = 0; i < 30; i++) refresh(1000 / 120);
  assert.ok(s.taps >= 3);
  assert.ok(counts().active >= 30);
});

void test('continuous idle playback and first Jump share the same music clock', async (t) => {
  const { audio, context } = await studio();
  audio.effects = false;
  await audio.prepare([], createGame());
  const { game, refresh, now } = await runway(t);
  game.audio.dispose();
  game.audio = audio;
  audio.tick(game.state);
  await Promise.resolve();
  const voices = context.starts.length;
  assert.ok(voices > 0);
  const start = now();
  const music = context.currentTime;
  const film = game.recordTime;
  for (let i = 1; i <= 720; i++) {
    context.currentTime = music + i / 120;
    refresh(1000 / 120);
  }
  game.action('secondary');
  const at = game.recordTime;
  assert.ok(Math.abs(at - film - (now() - start) / 1000) < STEP);
  assert.equal(game.state.phase, 'approach');
  assert.equal(game.state.taps, 0);
  context.currentTime += 1 / 120;
  refresh(1000 / 120);
  await Promise.resolve();
  assert.equal(context.starts.length, voices);
  assert.equal(
    game.recordedEvents.findLast((e) => e.kind === 'jump')?.time,
    at,
  );
  assert.equal(game.frames.at(0)?.time, at);
});

void test('an external frame driver cannot overpaint the waiting horse or change the first recorded jump', async (t) => {
  const { game, draw } = await arena(t);
  await game.launch();
  reach(game, 'runup');
  game.clock.reset();
  const sample = structuredClone(game.state);
  const clock = createClock();
  let ticks = game.recordTick;
  let film = game.recordTime;
  t.mock.method(performance, 'now', () => game.last);
  const step = (ms: number) => {
    clock.advance(
      sample,
      ms / 1000,
      (span) => {
        ticks++;
        film += span;
      },
      sceneRate,
    );
    advanceFrame(game, game.last + ms);
  };
  for (let i = 0; i < 60; i++) step(1000 / 120);
  draw.mock.resetCalls();
  for (let i = 0; i < 720; i++) step(1000 / 120);
  assert.ok(
    draw.mock.callCount() <= 145,
    'idle driver repainted ' + draw.mock.callCount() + ' times',
  );
  assert.equal(game.recordTick, ticks);
  assert.ok(Math.abs(sample.time - game.state.time) < 1e-8);
  assert.ok(Math.abs(film - game.recordTime) < 1e-8);
  assert.equal(game.frames.length, 0);
  game.action('secondary');
  act(sample, 'secondary');
  for (const ms of [1, 4, 17, 26, 2, 35, 44, 8, 66, 5, 14]) {
    step(ms);
    assert.equal(game.recordTick, ticks);
    assert.equal(game.state.x, sample.x);
    assert.equal(game.state.y, sample.y);
    assert.equal(game.state.phaseTime, sample.phaseTime);
  }
  assert.equal(game.frames[0]?.phase, 'approach');
  assert.equal(game.frames[0]?.x, TRACK.start);
});

void test('changing the HUD, preferences or export owner interrupts a sleeping Run immediately', async (t) => {
  const { game, refresh, draw } = await runway(t);
  Object.assign(game.canvas, { getBoundingClientRect: () => ({ top: 8 }) });
  const resize = t.mock.method(game.renderer, 'resize', () => {});
  const hud = Object.assign(document.createElement('div'), {
    getBoundingClientRect: () => ({ bottom: 125 }),
  });
  game.observeHud(hud);
  refresh(1);
  assert.equal(game.renderer.hudInset, 129);
  assert.equal(resize.mock.callCount(), 1);
  assert.equal(draw.mock.callCount(), 1);
  game.setPreference('reduced', true);
  refresh(1);
  assert.equal(draw.mock.callCount(), 2);
  const before = game.state.time;
  game.setExporting(true);
  refresh(100);
  refresh(100);
  assert.equal(draw.mock.callCount(), 2);
  game.setExporting(false);
  refresh(1);
  assert.equal(draw.mock.callCount(), 3);
  assert.ok(game.state.time - before < 0.05, 'idle clock consumed export time');
});

void test('hiding the page during idle cancels the timer and never moves the waiting horse until manual resume', async (t) => {
  const { game, draw, refresh, counts } = await runway(t);
  const stamp = game.state.time;
  const hidden = (value: boolean) => {
    Object.assign(document, { hidden: value });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  hidden(true);
  refresh(1);
  refresh(1);
  const after = counts();
  game.action('primary');
  refresh(3000);
  hidden(false);
  refresh(10);
  assert.equal(game.state.paused, true);
  assert.equal(game.state.time, stamp);
  assert.equal(game.state.taps, 0);
  assert.deepEqual(counts(), after);
  game.pause(false);
  refresh(1);
  assert.equal(draw.mock.callCount(), after.paints + 1);
  assert.equal(game.state.firstRun, 'waiting');
  assert.ok(game.state.time - stamp < 0.05);
  game.home();
  const calls = counts().rafs;
  refresh(500);
  assert.equal(counts().rafs, calls);
  assert.equal(game.last, 0, 'next countdown would inherit elapsed menu time');
});

void test('genuine late frames resume reducing quality as soon as play starts', async (t) => {
  const { game, refresh, counts } = await runway(t);
  game.action('primary');
  for (let i = 0; i < 42; i++) refresh(1000 / 30);
  assert.equal(counts().active, 42);
  assert.equal(counts().paints, 42);
  assert.equal(counts().density, 0.55);
  assert.equal(counts().resolution, 2);
});

void test('resuming before the browser delivers its paused picture leaves hidden time out of the first gesture', async (t) => {
  const { game, spend, refresh } = await runway(t);
  const stamp = game.recordTime;
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(game.state.paused, true);
  spend(4000);
  game.pause(false);
  game.action('primary');
  assert.equal(game.state.taps, 1);
  assert.equal(
    game.recordedEvents.findLast((e) => e.kind === 'tap')?.time,
    stamp,
  );
  refresh(1000 / 60);
  assert.ok(game.recordTime - stamp < 0.025);
});

void test('a closed arena never requests another animation frame from its idle timer', async (t) => {
  const { game, refresh, counts } = await runway(t);
  game.dispose();
  const final = counts();
  refresh(100);
  refresh(100);
  assert.deepEqual(counts(), final);
});
