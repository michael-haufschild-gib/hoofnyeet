import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { GameController } from '../lib/game/controller';
import { relicArt } from '../lib/game/content';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { GameRenderer } from '../lib/game/renderer';
import { newRun } from '../lib/game/run';
import { savedRun } from '../lib/game/session/checkpoints';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { restorePicture } from '../lib/game/session/session-input';
import { jumpTarget, type Phase } from '../lib/game/simulation';
import { readSave } from '../lib/game/storage';

// Drive the actual launch, clock, physics and settlement. Keep artwork off
// the network, and round-trip through a fresh local store for each test.
async function arena(t: TestContext, run = newRun('tour', 127)) {
  const store = new Map<string, string>();
  const browser = Object.assign(new EventTarget(), {
    location: { search: '' },
    performance,
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  Object.assign(globalThis, {
    window: browser,
    document: Object.assign(new EventTarget(), {
      hidden: false,
      createElement: () => new EventTarget(),
    }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  await initPhysics();
  const game = new GameController(document.createElement('canvas'), () => {});
  t.after(() => game.dispose());
  game.run = run;
  game.screen = 'briefing';
  game.save.controlsSeen = true;
  game.physics = CrashWorld;
  const renderer = new GameRenderer(game.canvas, 1);
  renderer.ready = true;
  game.graphics = renderer;
  game.abilityIcons.set(relicArt(run.ability), document.createElement('img'));
  t.mock.method(renderer, 'event', () => {});
  const draw = t.mock.method(renderer, 'draw', () => {});
  const prepare = t.mock.method(renderer, 'prepareLevel', async () => {});
  return { game, run, prepare, draw, reload: () => readSave(game.storage) };
}

function reach(game: GameController, phase: Phase) {
  for (let i = 0; i < 1200 && game.state.phase !== phase; i++)
    advanceFrame(game, game.last + 1000 / 60);
  assert.equal(game.state.phase, phase, game.error);
}

async function miss(game: GameController) {
  await game.launch();
  reach(game, 'runup');
  game.action('secondary');
  reach(game, 'landing');
  assert.equal(game.state.failed, true);
}

void test('the first missed frame spends a stamp, and Home or a preference write cannot roll it back', async (t) => {
  const { game, run, reload } = await arena(t);
  await miss(game);
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().run?.settledAttempt, 1);
  assert.equal(game.save.run?.result?.failed, true);
  assert.equal(run.status, 'playing');
  assert.equal(run.result, null);
  assert.equal(game.screen, 'game');
  game.pause(true);
  game.setPreference('reduced', true);
  game.home();
  game.setPreference('gentle', true);
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().rounds, 0);
  await game.resumeRun();
  reach(game, 'runup');
  assert.equal(game.run?.attempt, 2);
  // Hitting the solid post without jumping is also a confirmed miss.
  reach(game, 'landing');
  assert.equal(reload().run?.insurance, 1);
  assert.equal(reload().run?.settledAttempt, 2);
});

void test('losing the only policy removes the tour immediately without losing a parked daily', async (t) => {
  const single = newRun('tour', 127, false, undefined, 'uninsured');
  const { game, reload } = await arena(t, single);
  game.save.wins = 2;
  game.save.run = newRun('daily', undefined, true, '2026-12-15');
  await miss(game);
  assert.equal(savedRun(reload(), 'tour'), null);
  game.pause(true);
  game.home();
  await game.resumeRun();
  assert.equal(game.screen, 'home');
  assert.equal(savedRun(game.save, 'tour'), null);
  assert.equal(savedRun(reload(), 'daily')?.dailyDate, '2026-12-15');
});

void test('an archived v7 missed daily remains playable through final havoc and banks one result, one unlock and one loss', async (t) => {
  const daily = newRun(
    'daily',
    undefined,
    false,
    '2026-12-15',
    'standard',
    'classic',
    7,
  );
  const { game, reload } = await arena(t, daily);
  game.save.run = newRun('tour', 89);
  daily.world = 'candy';
  await miss(game);
  const first = game.state.havoc;
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().unlocked.includes('lucky'), false);
  game.pause(true);
  game.graphicsLost = true;
  advanceFrame(game, game.last + 100);
  game.graphicsLost = false;
  game.pause(false);
  game.action('primary');
  game.action('secondary');
  assert.equal(game.state.wreck?.kicks, 2);
  assert.equal(game.state.wreck?.abilityReady, false);
  reach(game, 'results');
  advanceFrame(game, game.last + 16);
  const save = reload();
  assert.ok(game.state.havoc > first);
  assert.equal(save.run?.result?.havoc, game.state.havoc);
  assert.equal(save.bestHavoc, game.state.havoc);
  assert.equal(save.rounds, 1);
  assert.deepEqual(
    save.unlocked.filter((id) => id === 'lucky'),
    ['lucky'],
  );
  assert.equal(save.run?.insurance, 2);
  assert.equal(save.run?.dailyDate, '2026-12-15');
  assert.equal(savedRun(save, 'tour')?.seed, 89);
  assert.equal(game.shareRecording().frames.at(-1)?.havoc, game.state.havoc);
});

void test('Lucky absorbs the first friend-link miss before reload without touching either personal slot', async (t) => {
  const friend = newRun('tour', 16);
  friend.target = 0;
  friend.passives = ['lucky'];
  const { game, reload } = await arena(t, friend);
  game.save.run = newRun('tour', 99);
  game.save.parked = newRun('daily', undefined, false, '2026-12-15');
  await miss(game);
  assert.equal(reload().linked?.luckyUsed, true);
  assert.equal(reload().linked?.insurance, 3);
  reach(game, 'results');
  await miss(game);
  game.home();
  const save = reload();
  assert.equal(save.linked?.insurance, 2);
  assert.equal(save.linked?.target, 0);
  assert.equal(save.run?.seed, 99);
  assert.equal(save.parked?.mode, 'daily');
});

void test('failed preparation, a live jump and an undecided landing keep all stamps', async (t) => {
  const { game, prepare, reload } = await arena(t);
  prepare.mock.mockImplementationOnce(async () => {
    throw new Error('Missing artwork');
  });
  await game.launch();
  assert.equal(game.error, 'Missing artwork');
  assert.equal(game.run?.attempt, 0);
  await game.launch();
  reach(game, 'runup');
  for (let i = 0; i < 700 && !jumpTarget(game.state).ready; i++)
    advanceFrame(game, game.last + 1000 / 60);
  game.action('secondary');
  reach(game, 'flight');
  assert.equal(reload().run?.attempt, 1);
  assert.equal(reload().run?.insurance, 3);
  reach(game, 'landing');
  assert.equal(game.state.failed, false);
  game.pause(true);
  game.home();
  assert.equal(reload().run?.insurance, 3);
  assert.equal(reload().run?.result, null);
});

void test('a failed Quick Play cannot consume the saved tour policy', async (t) => {
  const { game, reload } = await arena(t, newRun('quick', 11));
  game.save.run = newRun('tour', 92);
  await miss(game);
  game.home();
  assert.equal(reload().run?.insurance, 3);
  assert.equal(reload().run?.attempt, 0);
});

void test('a v7 last-stamp miss in private browsing stays playable through the loss screen', async (t) => {
  const friend = newRun(
    'tour',
    61,
    false,
    undefined,
    'uninsured',
    'classic',
    7,
  );
  friend.target = 4020;
  const { game } = await arena(t, friend);
  game.storage = undefined;
  game.save.run = newRun('tour', 34);
  await game.launch();
  reach(game, 'runup');
  assert.equal(game.save.linked?.insurance, 1);
  game.action('secondary');
  reach(game, 'landing');
  assert.equal(game.save.linked, null);
  game.action('primary');
  assert.equal(game.state.wreck?.kicks, 2);
  reach(game, 'results');
  assert.equal(friend.status, 'lost');
  assert.equal(friend.insurance, 0);
  assert.equal(friend.result?.failed, true);
  game.home();
  assert.equal(game.save.linked, null);
  assert.equal(game.save.run?.seed, 34);
});

void test('a fast display paints every moving pose once, including input between ticks', async (t) => {
  const { game, draw } = await arena(t);
  await game.launch();
  reach(game, 'runup');
  draw.mock.resetCalls();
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
  assert.equal(game.recordTick - start, 24);
  assert.equal(draw.mock.callCount(), 24);
  const time = game.state.time;
  game.action('primary');
  advanceFrame(game, game.last + 1);
  advanceFrame(game, game.last + 1);
  assert.equal(game.state.time, time);
  assert.equal(draw.mock.callCount(), 25);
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

void test('a missed v8 jump has no old kick or call mode and a second press cannot score against the post', async (t) => {
  const { game, reload } = await arena(
    t,
    newRun('daily', undefined, false, '2026-12-15'),
  );
  await miss(game);
  const initial = game.state.wreck;
  assert.equal(initial?.kicks, 0);
  assert.equal(initial?.abilityReady, false);
  assert.equal(initial?.show, undefined);
  assert.equal(initial?.jumpMiss, 'early');
  assert.equal(initial?.havoc, 0);
  const missedAt = game.state.time;
  game.action('primary');
  game.action('secondary');
  reach(game, 'results');
  assert.ok(game.state.time - missedAt < 1.5);
  const strike = game.state.wreck?.show?.stomp?.strike;
  if (!strike) assert.fail('The post gets a shoe too');
  assert.equal(strike.points, 0);
  assert.equal(game.state.havoc, 0);
  const after = reload();
  assert.equal(after.bestHavoc, 0);
  assert.equal(after.run?.insurance, 2);
  assert.equal(after.run?.result?.failed, true);
  assert.ok(after.unlocked.includes('lucky'));
  assert.equal(after.rounds, 1);
  assert.equal(game.shareRecording().frames.at(-1)?.wreck?.jumpMiss, 'early');
});

void test('a late post collision leaves the free shoe on screen', async (t) => {
  const run = newRun('tour', 4029738188);
  run.stage = run.attempt = 2;
  const { game } = await arena(t, run);
  await game.launch();
  reach(game, 'runup');
  game.held.add(game.save.primaryKey);
  game.action('primary');
  reach(game, 'results');
  const w = game.state.wreck;
  const strike = w?.show?.stomp?.strike;
  if (!w || !strike) assert.fail('Expected the shoe');
  assert.equal(w.jumpMiss, 'post');
  assert.equal(strike.points, 0);
  assert.ok(w.time - strike.at >= 0.2);
  assert.ok(w.time < 1.5);
});
