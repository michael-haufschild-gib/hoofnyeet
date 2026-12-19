import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { GameRenderer } from '../lib/game/renderer';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { STEP, TRACK } from '../lib/game/simulation';
import { drop } from './support/landing';
import { menu } from './support/menu';

function landing(t: TestContext) {
  const { game, win } = menu();
  Object.assign(win, { performance });
  const { state, wreck } = drop({
    version: 9,
    ability: 'blackhole',
    catches: 6,
    passives: ['magnet'],
    quality: 0.95,
    speed: 300,
    seed: 31,
  });
  game.graphics = new GameRenderer(game.canvas, 1);
  game.graphics.ready = true;
  t.mock.method(game.graphics, 'draw', () => {});
  t.mock.method(game.graphics, 'observeFrame', () => false);
  t.mock.method(game.graphics, 'event', () => {});
  game.screen = 'game';
  game.physics = CrashWorld;
  game.state = state;
  game.crash = wreck;
  game.last = 1000;
  t.after(() => game.dispose());
  return { game, state, wreck };
}

void test('a slow phone skips invisible body poses while preserving each physics-tick distance peak', async (t) => {
  await initPhysics();
  const { game, state, wreck } = landing(t);
  const step = wreck.step.bind(wreck);
  const snapshot = wreck.snapshot.bind(wreck);
  const calls = t.mock.method(wreck, 'snapshot');
  const poses = new Map<number, ReturnType<typeof snapshot>>();
  const origin = wreck.origin;
  let peak = state.distance;
  let ticks = 0;
  t.mock.method(wreck, 'step', (dt: number) => {
    wreck.origin = origin;
    step(dt);
    ticks++;
    // Force a one-tick distance record between two samples.
    if (ticks === 3) wreck.origin += 50000;
    const pose = snapshot();
    poses.set(pose.time, pose);
    peak = Math.max(peak, (pose.focusX - TRACK.trampoline) / 10);
  });
  for (let i = 1; i <= 24; i++) {
    advanceFrame(game, 1000 + i * (1000 / 15));
    assert.equal(state.distance, peak);
    assert.deepEqual(state.wreck, snapshot());
  }
  assert.ok(ticks > 140);
  assert.ok(game.frames.length >= Math.floor(ticks / 4));
  for (const frame of game.frames) {
    assert.ok(frame.wreck && frame.wreck.time > 0);
    assert.deepEqual(frame.wreck, poses.get(frame.wreck.time));
  }
  for (const { result } of calls.mock.calls)
    assert.ok(result && (result.focusX - TRACK.trampoline) / 10 < peak);
  const extracted = calls.mock.callCount();
  assert.ok(extracted < ticks * 0.7, 'painted ' + extracted + ' of ' + ticks);
});

void test('frozen ticks retain the current picture while still recording on the regular cadence', async (t) => {
  await initPhysics();
  const { game, state, wreck } = landing(t);
  advanceFrame(game, 1010);
  const before = state.wreck;
  const elapsed = wreck.elapsed;
  state.hitStop = STEP * 11;
  const calls = t.mock.method(wreck, 'snapshot');
  advanceFrame(game, 1078);
  assert.equal(wreck.elapsed, elapsed);
  assert.equal(calls.mock.callCount(), 0);
  assert.equal(state.wreck, before);
  assert.ok(game.frames.length >= 2);
  assert.equal(game.frames.at(-1)?.wreck, before);
});

void test('a displayed solver tick reads the controlled body only once after physics', async (t) => {
  await initPhysics();
  const { game, state, wreck } = landing(t);
  const reads = t.mock.method(wreck.focus, 'translation');
  const step = wreck.step.bind(wreck);
  t.mock.method(wreck, 'step', (dt: number) => {
    step(dt);
    reads.mock.resetCalls();
  });
  advanceFrame(game, 1028);
  assert.equal(game.recordTick, 3);
  assert.equal(state.wreck?.time, wreck.elapsed);
  assert.equal(reads.mock.callCount(), 1);
});
