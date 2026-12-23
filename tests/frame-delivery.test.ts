import test from 'node:test';
import assert from 'node:assert/strict';
import { newRun } from '../lib/game/run';
import { advanceFrame, layoutChanged } from '../lib/game/session/frame-loop';
import { restorePicture } from '../lib/game/session/session-input';
import { jumpTarget, TRACK } from '../lib/game/simulation';
import { arena, reach, miss } from './support/arena';

for (const [version, stepCount] of [
  [9, 24],
  [10, 39],
] as const)
  void test(`a fast display paints every moving pose once, including input between ticks on v${version}`, async (t) => {
    const run = newRun('tour', 127, false, '', 'standard', 'classic', version);
    const { game, draw } = await arena(t, run);
    await game.launch();
    reach(game, 'runup');
    draw.mock.resetCalls();
    // Begin exactly on a new display interval. Newer courses compress
    // the opening gallop but still paint each distinct pose once.
    game.clock.reset();
    const start = game.recordTick;
    for (let i = 0; i < 48; i++) {
      const before = game.state.time;
      const calls = draw.mock.callCount();
      advanceFrame(game, game.last + 1000 / 240);
      assert.equal(
        draw.mock.callCount() - calls,
        Number(game.state.time !== before),
      );
    }
    assert.equal(game.recordTick - start, stepCount);
    assert.equal(draw.mock.callCount(), stepCount);
    const time = game.state.time;
    game.action('primary');
    advanceFrame(game, game.last + 1);
    advanceFrame(game, game.last + 1);
    assert.equal(game.state.time, time);
    assert.equal(draw.mock.callCount(), stepCount + 1);
  });

for (const wait of ['pagehide', 'handoff'] as const)
  void test(`resuming after ${wait} before the next frame leaves time to jump at the post`, async (t) => {
    const { game } = await arena(t);
    await game.launch();
    reach(game, 'runup');
    game.pointerDown('pad-1-primary', 'primary', 'touch');
    const post = TRACK.trampoline - TRACK.width / 2;
    for (let i = 0; i < 600 && game.state.x < post - 24; i++)
      advanceFrame(game, game.last + 1000 / 60);
    assert.equal(jumpTarget(game.state).ready, true);
    const now = game.last;
    if (wait === 'pagehide') {
      window.dispatchEvent(new Event('pagehide'));
      assert.equal(game.state.paused, true);
      game.pause(false);
    } else {
      game.setExporting(true);
      t.mock.method(performance, 'now', () => now + 5000);
      game.setExporting(false);
    }
    advanceFrame(game, now + 5000 + 1000 / 60);
    game.action('secondary');
    assert.equal(game.state.phase, 'approach');
  });

void test('hit stop holds the picture while audio and recording continue, then restores live controls', async (t) => {
  const { game, draw } = await arena(t);
  await miss(game);
  for (let i = 0; i < 240 && game.state.hitStop < 0.045; i++)
    advanceFrame(game, game.last + 1000 / 120);
  assert.ok(game.state.hitStop >= 0.045, 'miss must reach an impact');
  const start = game.recordTick;
  const time = game.state.time;
  const poses = game.frames.length;
  draw.mock.resetCalls();
  const audio = t.mock.method(game.audio, 'tick');
  for (let i = 0; i < 4; i++) advanceFrame(game, game.last + 1000 / 120);
  assert.equal(game.state.time, time);
  assert.equal(game.recordTick - start, 4);
  assert.equal(game.frames.length, poses + 1);
  assert.equal(game.frames.at(-1)?.sceneTime, time);
  assert.equal(audio.mock.callCount(), 4);
  assert.equal(draw.mock.callCount(), 0);
  game.action('primary');
  advanceFrame(game, game.last + 1);
  assert.equal(game.state.time, time);
  assert.equal(draw.mock.callCount(), 1);
  for (let i = 0; i < 16 && game.state.time === time; i++)
    advanceFrame(game, game.last + 1000 / 120);
  assert.ok(game.state.time > time);
  assert.equal(draw.mock.callCount(), 2);
});

void test('a stationary frame repaints after resume, preferences, export, layout and picture restoration', async (t) => {
  const { game, draw } = await arena(t);
  await game.launch();
  advanceFrame(game, 10);
  const time = game.state.time;
  Object.assign(game.canvas, { getBoundingClientRect: () => ({ top: 0 }) });
  t.mock.method(game.renderer, 'resize', () => {});
  const paintsOnce = () => {
    draw.mock.resetCalls();
    advanceFrame(game, game.last + 0.1);
    advanceFrame(game, game.last + 0.1);
    assert.equal(game.state.time, time);
    assert.equal(draw.mock.callCount(), 1);
  };
  game.setPreference('reduced', true);
  paintsOnce();
  game.setExporting(true);
  game.setExporting(false);
  paintsOnce();
  game.resizePending = true;
  paintsOnce();
  game.pause(true);
  paintsOnce();
  game.graphicsLost = true;
  restorePicture(game);
  paintsOnce();
  game.pause(false);
  paintsOnce();
});

void test('removing the play HUD waits for the settled arena size before repainting results', async (t) => {
  const { game, draw } = await arena(t);
  const bounds = t.mock.fn(() => ({ top: 0, width: 390, height: 727 }));
  Object.assign(game.canvas, {
    getBoundingClientRect: bounds,
    parentElement: document.createElement('section'),
  });
  const hud = Object.assign(document.createElement('div'), {
    getBoundingClientRect: () => ({ bottom: 124 }),
  });
  Object.assign(ResizeObserver.prototype, { unobserve() {} });
  await miss(game);
  game.observeHud(hud);
  reach(game, 'results');
  assert.equal(game.renderer.hudInset, 136);
  bounds.mock.resetCalls();
  draw.mock.resetCalls();
  game.observeHud(null);
  advanceFrame(game, game.last + 16);
  assert.equal(bounds.mock.callCount(), 0);
  assert.equal(draw.mock.callCount(), 0);

  // The arena observer reports the space reclaimed from the action pads.
  bounds.mock.mockImplementation(() => ({ top: 0, width: 390, height: 844 }));
  layoutChanged(game, 'arena');
  assert.equal(game.renderer.h, 844);
  advanceFrame(game, game.last + 16);
  advanceFrame(game, game.last + 16);
  assert.equal(game.renderer.hudInset, 80);
  assert.equal(draw.mock.callCount(), 1);

  // A scrubbed replay has no current result picture to keep on screen.
  game.replayIncident();
  game.observeHud(hud);
  game.seek(0);
  advanceFrame(game, game.last + 16);
  assert.equal(game.renderer.hudInset, 136);
  game.skipReplay();
  game.observeHud(null);
  advanceFrame(game, game.last + 16);
  assert.equal(game.renderer.hudInset, 80);

  // A standalone canvas has no arena resize to wait for.
  Object.assign(game.canvas, { parentElement: null });
  game.observeHud(hud);
  advanceFrame(game, game.last + 16);
  game.observeHud(null);
  assert.equal(game.resizePending, true);
});

void test('a 120 Hz phone still handles every RUN between draws and keeps the same game and replay clocks', async (t) => {
  const { RenderBudget } = await import('../lib/game/art/render-budget');
  const { game, draw } = await arena(t);
  game.renderer.budget = new RenderBudget(2, true);
  await game.launch();
  reach(game, 'runup');
  game.clock.reset();
  game.action('primary');
  advanceFrame(game, game.last + 1000 / 120);
  const start = game.recordTick;
  const before = game.recordTime;
  draw.mock.resetCalls();
  for (let i = 0; i < 48; i++) advanceFrame(game, game.last + 1000 / 120);
  assert.ok(game.recordTick - start >= 48);
  assert.ok(Math.abs(game.recordTime - before - 0.4) < 1 / 120);
  assert.ok(
    draw.mock.callCount() >= 23 && draw.mock.callCount() < 32,
    'painted ' + draw.mock.callCount(),
  );
  const taps = game.state.taps;
  game.action('primary');
  const calls = draw.mock.callCount();
  advanceFrame(game, game.last + 1);
  assert.equal(draw.mock.callCount(), calls + 1);
  assert.equal(game.state.taps, taps + 1);
});
