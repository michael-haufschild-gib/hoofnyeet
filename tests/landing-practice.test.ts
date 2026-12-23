import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import RAPIER from '@dimforge/rapier2d-compat';
import { CrashWorld } from '../lib/game/crash';
import { newRun } from '../lib/game/run';
import { STEP } from '../lib/game/simulation';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { arena, reach } from './support/arena';
import { drop } from './support/landing';

async function course(t: TestContext) {
  const run = newRun('quick', 762817929);
  run.world = 'moon';
  run.ability = 'eject';
  run.passives = ['wings', 'feather', 'beans'];
  const result = await arena(t, run);
  result.game.save.controlsSeen = false;
  result.game.save.guide = true;
  return result;
}

function incident() {
  const { wreck } = drop({
    world: 'moon',
    seed: 762817929,
    ability: 'eject',
    passives: ['wings', 'feather', 'beans'],
    version: 10,
    finale: 'surgery',
  });
  try {
    return Array.from({ length: 24 }, (_, i) => {
      if (i === 3) wreck.action('primary');
      if (i === 12) wreck.action('secondary');
      wreck.step(STEP);
      return [wreck.snapshot(), wreck.drain()];
    });
  } finally {
    wreck.dispose();
  }
}

void test('the first course rehearses one silent landing before GO and keeps the first Run press', async (t) => {
  const { game, run } = await course(t);
  const expected = incident();
  const steps = t.mock.method(CrashWorld.prototype, 'step');
  const poses = t.mock.method(CrashWorld.prototype, 'snapshot');
  const log = t.mock.method(CrashWorld.prototype, 'drain');
  const release = t.mock.method(CrashWorld.prototype, 'dispose');
  const sounds = t.mock.method(game.audio, 'event');
  await game.preparePhysics();
  assert.equal(steps.mock.callCount(), 0);
  const launch = game.launch();
  game.dismissTutorial();
  assert.equal(run.attempt, 0);
  assert.equal(game.preparation?.guide, 'queued');
  await launch;
  assert.equal(game.error, '');
  assert.equal(steps.mock.callCount(), 1);
  assert.equal(steps.mock.calls[0]?.arguments[0], STEP);
  assert.equal(poses.mock.callCount(), 1);
  const first = poses.mock.calls[0]?.result;
  assert.equal(first?.time, STEP);
  assert.ok(first?.show?.bank);
  assert.equal(first?.focusId, first?.headId);
  assert.ok(
    log.mock.calls[0]?.result?.some((event) => event.sound === 'eject'),
  );
  assert.equal(release.mock.callCount(), 1);
  assert.equal(sounds.mock.callCount(), 0);
  assert.equal(game.crash, null);
  assert.equal(game.state.wreck, null);
  assert.equal(game.state.seed, run.seed);
  assert.equal(game.state.time, 0);
  assert.equal(game.frames.length, 0);
  assert.equal(game.recordedEvents.length, 0);
  game.action('primary', false, 'touch');
  reach(game, 'runup');
  advanceFrame(game, game.last + 1000 / 60);
  assert.equal(game.state.taps, 1);
  assert.equal(game.recordedEvents.filter((e) => e.kind === 'tap').length, 1);
  await game.launch();
  assert.equal(run.attempt, 2);
  assert.equal(steps.mock.callCount(), 1);
  assert.deepEqual(incident(), expected);
});

void test('an abandoned launch never consumes the next course’s practice', async (t) => {
  const { game, run } = await course(t);
  const steps = t.mock.method(CrashWorld.prototype, 'step');
  const pending = game.launch();
  await Promise.resolve();
  game.home();
  await pending;
  assert.equal(run.attempt, 0);
  assert.equal(steps.mock.callCount(), 0);
  game.run = run;
  game.screen = 'briefing';
  await game.launch();
  assert.equal(run.attempt, 1);
  assert.equal(steps.mock.callCount(), 1);
  assert.equal(game.tutorial, true);
});

void test('failed practice disposes the native allocations and retries without spending an attempt', async (t) => {
  const { game, run } = await course(t);
  const worlds = t.mock.method(RAPIER.World.prototype, 'free');
  const queues = t.mock.method(RAPIER.EventQueue.prototype, 'free');
  const snapshot = t.mock.method(CrashWorld.prototype, 'snapshot');
  snapshot.mock.mockImplementationOnce(() => {
    throw new Error('Pose failed');
  });
  await game.launch();
  assert.equal(game.error, 'Pose failed');
  assert.equal(game.preparation?.failed, true);
  assert.equal(run.attempt, 0);
  assert.equal(worlds.mock.callCount(), 1);
  assert.equal(queues.mock.callCount(), 1);
  await game.launch();
  assert.equal(game.error, '');
  assert.equal(run.attempt, 1);
  assert.equal(worlds.mock.callCount(), 2);
  assert.equal(queues.mock.callCount(), 2);
});

void test('an interrupted build frees both native allocations even before the first snapshot', async (t) => {
  const { game } = await course(t);
  const worlds = t.mock.method(RAPIER.World.prototype, 'free');
  const queues = t.mock.method(RAPIER.EventQueue.prototype, 'free');
  const floor = t.mock.method(RAPIER.World.prototype, 'createCollider');
  floor.mock.mockImplementationOnce(() => {
    throw new Error('No floor');
  });
  assert.throws(() => new CrashWorld(game.state), /No floor/);
  assert.equal(worlds.mock.callCount(), 1);
  assert.equal(queues.mock.callCount(), 1);
  const rig = t.mock.method(CrashWorld.prototype, 'spawn');
  rig.mock.mockImplementationOnce(() => {
    throw new Error('No rig');
  });
  assert.throws(() => new CrashWorld(game.state), /No rig/);
  assert.equal(worlds.mock.callCount(), 2);
  assert.equal(queues.mock.callCount(), 2);
});
