import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { controlPair } from '../app/arcade/pads';
import { ponyPose } from '../lib/game/art/pose';
import { Hoofbeats } from '../lib/game/audio/live-mix';
import { Rehearsal } from '../lib/game/crew/chicken';
import { flightFace } from '../lib/game/equipment/expressions';
import { newRun } from '../lib/game/run';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { createGame, PHYSICS, STEP, TRACK } from '../lib/game/simulation';
import { arena, reach } from './support/arena';

async function fresh(t: TestContext, version = 10) {
  const run = newRun('tour', 127, false, '', 'standard', 'classic', version);
  const { game } = await arena(t, run);
  game.save.controlsSeen = false;
  t.mock.method(game.renderer, 'observeFrame', () => false);
  await game.launch();
  game.dismissTutorial();
  const frame = (ms: number) => advanceFrame(game, game.last + ms);
  return { game, run, frame, s: game.state };
}

void test('the waiting pony swishes her tail twice and stamps as the snort breaks her poker face', () => {
  const s = {
    ...createGame(),
    phase: 'runup' as const,
    firstRun: 'waiting' as const,
  };
  const pose = (at: number) => ponyPose(s, at);
  const look = (time: number) => flightFace({ ...s, time });
  assert.equal(look(2.25), 'deadpanFace');
  assert.equal(look(2.99), 'shadesFace');
  assert.ok(pose(3.25).tailAngle - pose(3.46).tailAngle > 0.72);
  const hoof = (at: number) => pose(at).legs[1] ?? 0;
  assert.ok(hoof(3.6) - hoof(3.7) > 0.36);
  assert.equal(look(3.68), 'trumpetFace');
  assert.ok(pose(3.68).headAngle < -0.23);
  assert.equal(look(3.68 + 4.2), 'deadpanFace');
  assert.equal(look(3.68 + 8.4), 'trumpetFace');
  for (const seam of [2.62, 4.02, 4.2]) {
    const before = pose(seam - 1e-5);
    const after = pose(seam + 1e-5);
    assert.ok(Math.abs(after.headY - before.headY) < 0.01);
    assert.ok(Math.abs(after.bodyAngle - before.bodyAngle) < 0.01);
  }
  const sprint = { ...s, taps: 1, firstRun: undefined, time: 3.68 };
  assert.equal(flightFace(sprint), 'clenchFace');
  assert.notDeepEqual(ponyPose(sprint, 3.68), pose(3.68));
});

void test('waiting after the first guide animates the horse but cannot cost a try or burn through the opening gag', async (t) => {
  const { game, s, frame, run } = await fresh(t);
  if (!s.bill) assert.fail('Missing opening act');
  s.bill = { ...s.bill, opening: 'cinema' };
  reach(game, 'runup');
  const at = s.time;
  const start = ponyPose(s, s.time);
  const beats = new Hoofbeats();
  const moods = new Set();
  for (let i = 0; i < 180; i++) {
    frame(100);
    moods.add(flightFace(s));
  }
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
  assert.equal(s.phase, 'runup');
  assert.equal(s.phaseTime, 0);
  assert.equal(s.taps, 0);
  assert.equal(s.x, TRACK.start);
  assert.equal(run.attempt, 1);
  assert.equal(game.frames.length, 0);
  assert.ok(s.time > at + 16);
  assert.ok((s.filmTime ?? 0) > 18);
  assert.notDeepEqual(ponyPose(s, s.time).legs, start.legs);
  assert.equal(beats.due(s, 18), false);
  const shutters = () =>
    game.recordedEvents.filter((e) => e.sound === 'foley-shutter');
  assert.equal(shutters().length, 0);
  assert.equal(controlPair(s, true).primary.hot, true);
  game.pause(true);
  const stopped = s.time;
  game.action('primary');
  frame(100);
  assert.equal(s.time, stopped);
  game.pause(false);
  game.action('primary');
  assert.equal(s.taps, 1);
  assert.equal(s.speed, PHYSICS.minSpeed + PHYSICS.tapBoost);
  assert.equal(beats.due(s, 18), true);
  assert.equal(shutters().length, 1);
  assert.equal(game.frames[0]?.x, TRACK.start);
  assert.equal(game.frames[0]?.time, game.recordTime);
  frame(35);
  assert.ok(s.x > TRACK.start);
  assert.equal(shutters().length, 1);
  game.action('secondary');
  reach(game, 'flight');
  assert.equal(s.launched, true);
  assert.equal(s.failed, false);
  assert.equal(s.musicStart !== undefined, true);
});

void test('a first RUN during the count fires once on GO, then respects normal hold cadence', async (t) => {
  for (const held of [false, true]) {
    const { game, s } = await fresh(t);
    const controls = controlPair(s, true);
    assert.equal(controls.primary.disabled, false);
    assert.equal(controls.secondary.disabled, true);
    game.pointerDown('pad-1-primary', 'primary', 'touch');
    if (!held) game.releaseControl('pad-1-primary');
    game.action('primary', true);
    game.action('secondary', false, 'keyboard');
    assert.equal(game.playInput, 'touch');
    assert.equal(s.taps, 0);
    assert.equal(s.x, TRACK.start);
    reach(game, 'runup');
    assert.equal(s.taps, 1);
    assert.equal(game.playInput, 'touch');
    const launched = game.lastGallop;
    assert.ok(launched > 2);
    while (s.time < launched + 16 * STEP) advanceFrame(game, game.last + 4);
    assert.equal(s.taps, 1);
    while (s.time < launched + 19 * STEP) advanceFrame(game, game.last + 4);
    assert.equal(s.taps, held ? 2 : 1);
    assert.equal(s.phase, 'runup');
    assert.ok(s.x > TRACK.start);
  }
});

void test('pointer cancellation clears the pending first press and defers the weather entrance until RUN', async (t) => {
  const { game, s, frame } = await fresh(t);
  if (!s.bill) assert.fail('Missing opening act');
  s.bill = { ...s.bill, opening: 'saucer' };
  game.pointerDown('pad-1-primary', 'primary', 'touch');
  game.cancelPointer();
  assert.equal(s.paused, true);
  assert.equal(game.held.size, 0);
  game.pause(false);
  reach(game, 'runup');
  for (let i = 0; i < 32; i++) frame(100);
  assert.equal(s.x, TRACK.start);
  assert.equal(s.taps, 0);
  assert.equal(s.weather, undefined);
  game.action('primary');
  assert.equal(game.state.weather?.since, s.time);
  for (let i = 0; i < 8; i++) game.action('primary');
  frame(30);
  assert.equal(
    game.recordedEvents.filter((e) => e.sound === 'foley-ray').length,
    1,
  );
});

void test('the practice chicken and a real pony meet the board at the same speed and moment', async (t) => {
  for (const hz of [15, 60, 144]) {
    const { game, s, frame } = await fresh(t);
    reach(game, 'runup');
    game.clock.reset();
    const hen = new Rehearsal(
      { primaryKey: 'ArrowLeft', secondaryKey: 'ArrowRight' },
      true,
    );
    hen.press('primary', 'pad-1-primary');
    game.pointerDown('pad-1-primary', 'primary', 'touch');
    for (let i = 0; i < 4 * hz && !s.launched; i++) {
      if (i === hz) {
        hen.press('secondary');
        game.action('secondary', false, 'touch');
      }
      frame(1000 / hz);
      hen.advance(1 / hz);
      assert.equal(hen.state.x, s.x);
      assert.equal(hen.state.y, s.y);
      assert.equal(hen.state.speed, s.speed);
      assert.equal(hen.state.taps, s.taps);
      assert.equal(hen.state.phase, s.phase);
    }
    assert.equal(hen.state.launched, true);
    assert.equal(hen.state.takeoffError, s.takeoffError);
    assert.equal(hen.state.quality, s.quality);
  }
});

void test('a fresh binding can take over a held RUN, and repeating it after an early jump never takes control back', async (t) => {
  const { game, s } = await fresh(t);
  game.pointerDown('pad-7-primary', 'primary', 'touch');
  reach(game, 'runup');
  assert.equal(game.playInput, 'touch');
  game.action('primary', false, 'keyboard');
  assert.equal(game.playInput, 'keyboard');
  const taps = s.taps;
  game.action('secondary', false, 'touch');
  assert.equal(game.playInput, 'touch');
  assert.equal(s.phase, 'approach');
  game.action('primary', true, 'keyboard');
  assert.equal(game.playInput, 'touch');
  reach(game, 'flight');
  game.action('primary', true, 'keyboard');
  assert.equal(s.flaps, s.maxFlaps);
  assert.equal(s.taps, taps);
  game.releaseControl('pad-7-primary');
  assert.equal(game.held.size, 0);
});

void test('after the first guide a deliberate false start or a run into the post still has consequences', async (t) => {
  for (const jump of [true, false]) {
    const { game, s } = await fresh(t);
    reach(game, 'runup');
    game.action(jump ? 'secondary' : 'primary');
    reach(game, 'landing');
    assert.equal(s.jumpMiss, jump ? 'early' : 'post');
    assert.equal(s.failed, true);
  }
});

void test('a second thumb can RUN on the way down, then only new presses buck or bite', async (t) => {
  const { game, s, frame, run } = await fresh(t);
  reach(game, 'runup');
  game.pointerDown('pad-1-secondary', 'secondary', 'touch');
  for (const ms of [29, 31, 67, 4, 53, 95, 6, 67, 81, 46]) frame(ms);
  assert.equal(s.phase, 'approach');
  assert.ok(s.vy > 0 && s.y < 0);
  game.pointerDown('pad-2-primary', 'primary', 'touch');
  game.pointerDown('pad-2-primary', 'primary', 'touch');
  game.action('primary', true);
  for (const ms of [87, 31, 75, 6]) frame(ms);
  assert.equal(s.taps, 1);
  assert.equal(Boolean(s.vault), false);
  assert.equal(game.held.size, 2);
  game.releaseControl('pad-2-primary');
  game.releaseControl('pad-1-secondary');
  game.pointerDown('pad-3-primary', 'primary', 'touch');
  game.pointerDown('pad-4-secondary', 'secondary', 'touch');
  reach(game, 'flight');
  assert.equal(s.vault?.bucks, 1);
  assert.equal(s.vault?.bites, 1);
  assert.equal(s.flaps, s.maxFlaps);
  assert.equal(s.taps, 1);
  assert.equal(s.quality, 1);
  assert.equal(run.insurance, 3);
});

void test('returning Quick accepts one right-pad stride before GO and cancels cleanly back to a trot', async (t) => {
  for (const cancelled of [false, true]) {
    const { game } = await arena(t, newRun('quick', 127));
    await game.launch();
    const s = game.state;
    assert.equal(s.phase, 'countdown');
    assert.equal(s.firstRun, undefined);
    const pair = controlPair(s, true);
    assert.equal(pair.primary.disabled, false, 'right RUN accepts a hold');
    assert.equal(pair.secondary.disabled, true, 'JUMP waits for GO');
    game.pointerDown('pad-1-primary', 'primary', 'touch');
    game.releaseControl('pad-1-primary');
    game.action('primary', false, 'keyboard');
    assert.equal(s.taps, 0);
    assert.equal(s.x, TRACK.start);
    if (cancelled) {
      game.pause(true);
      assert.equal(controlPair(s, true).primary.disabled, true);
      game.pause(false);
    }
    reach(game, 'runup');
    advanceFrame(game, game.last + 100);
    assert.ok(s.x > TRACK.start);
    assert.equal(s.taps, cancelled ? 0 : 1);
    assert.equal(s.firstRun, undefined);
  }
});

void test('the old countdown and the automatic trot are intact for prior course links and repeat Quick plays', async (t) => {
  for (const v of [7, 8, 9]) {
    const { game, s, frame } = await fresh(t, v);
    assert.equal(controlPair(s, true).primary.disabled, true);
    game.action('primary');
    reach(game, 'runup');
    frame(100);
    assert.ok(s.x > TRACK.start);
    assert.equal(s.taps, 0);
  }
  const { game } = await arena(t, newRun('quick', 127));
  await game.launch();
  reach(game, 'runup');
  advanceFrame(game, game.last + 100);
  assert.ok(game.state.x > TRACK.start);
  assert.equal(game.state.taps, 0);
});
