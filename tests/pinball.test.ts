import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { GameRenderer } from '../lib/game/renderer';
import { replayFrame } from '../lib/game/replay';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { captureMotion, restoreMotion } from '../lib/game/sharing/body-motion';
import { createGame, STEP } from '../lib/game/simulation';
import { until, spendKicks } from './support/encore';
import { menu } from './support/menu';

async function machine(t: TestContext, riders = 0) {
  await initPhysics();
  const game = createGame();
  game.contentVersion = 7; // Manual FLIP, before automatic bounce shots.
  game.phase = 'landing';
  game.launched = true;
  game.bill = { opening: 'cinema', apex: 'cannon', finale: 'billiards' };
  game.crew = boardingOrder('farm', 453);
  for (let i = 0; i < riders; i++)
    game.crew = passGate(game.crew, untilGate(i, 0), true, 0.46);
  game.impactX = 2810;
  game.vx = 510;
  game.vy = 382;
  const world = new CrashWorld(game);
  t.after(() => world.dispose());
  const frame = () => ({
    ...game,
    time: world.elapsed,
    wreck: world.snapshot(),
  });
  const pad = () => controlPair(frame(), false).secondary;
  const table = () => world.snapshot().show?.pinball;
  return { world, frame, pad, table };
}

void test('a rolling spare part lights the real right pad and consumes only its first live press', async (t) => {
  const { world, table, pad } = await machine(t);
  world.action('secondary');
  spendKicks(world);
  until(world, 8.23);
  assert.equal(pad().label, 'FLIP');
  assert.equal(pad().hot, false);
  world.action('secondary');
  until(world, 8.45);
  assert.equal(pad().hot, true);
  assert.equal(pad().disabled, false);
  assert.match(pad().detail, /50/);
  world.action('secondary', true);
  const before = table();
  assert.deepEqual(before?.shots, []);
  until(world, 8.73);
  assert.match(pad().detail, /100/);
  until(world, 8.97);
  assert.match(pad().detail, /150/);
  for (let i = 0; i < 11; i++) world.action('secondary');
  const shot = table()?.shots[0];
  assert.equal(shot?.banks, 2);
  assert.equal(table()?.shots.length, 1);
  assert.equal(before?.shots.length, 0);
  assert.equal(shot?.potted, undefined);
  assert.equal(pad().hot, false);
  assert.equal(world.snapshot().show?.lastTap, undefined);
  until(world, 9.6);
  assert.equal((table()?.shots[0]?.potted ?? 0) > 9.3, true);
  assert.equal(shot?.potted, undefined);
  assert.equal(
    world.drain().filter((e) => e.sound === 'foley-twang').length,
    1,
  );
});

void test('ball play shares a press with an unused ability or a crew delivery and preserves both left beats', async (t) => {
  const { world, pad, table } = await machine(t, 2);
  spendKicks(world);
  until(world, 7.65);
  world.action('primary');
  until(world, 8.52);
  assert.notEqual(pad().label, 'FLIP');
  assert.match(pad().detail, /Flip/);
  world.action('secondary');
  assert.equal(world.snapshot().abilityReady, false);
  assert.equal(table()?.shots[0]?.banks, 0);
  until(world, 9.4);
  world.action('primary');
  until(world, 10.55);
  assert.match(pad().label, /CALL/);
  assert.match(pad().detail, /200/);
  world.action('secondary');
  assert.equal(world.snapshot().show?.calls, 1);
  assert.equal(world.snapshot().show?.bounces, 2);
  assert.equal(table()?.shots[1]?.banks, 1);
  assert.equal(world.snapshot().show?.duet, undefined);
  assert.equal(world.snapshot().show?.surgery, undefined);
});

void test('one missed catch wipes the multiplier and late flailing cannot earn a phantom third pot', async (t) => {
  const { world, table } = await machine(t);
  world.action('secondary');
  spendKicks(world);
  for (const at of [8.95, 10.8, 12.25]) {
    until(world, at);
    world.action('secondary');
  }
  until(world, 13.31);
  assert.deepEqual(
    table()?.shots.map((s) => [s.turn, s.points]),
    [
      [0, 150],
      [2, 100],
    ],
  );
  assert.equal(table()?.puntAt, undefined);
  world.action('primary');
  assert.equal(world.snapshot().show?.stomp?.at, world.elapsed);
});

void test('an untouched machine rewards nobody and coughs up the three parts instead of singing', async (t) => {
  const { world, table } = await machine(t);
  until(world, 13.27);
  assert.deepEqual(table()?.shots, []);
  assert.equal(table()?.puntAt, undefined);
  assert.match(world.snapshot().caption, /GLASS/);
  const sounds = world.drain().map((e) => e.sound);
  assert.equal(sounds.filter((s) => s === 'foley-raspberry').length, 1);
  assert.equal(sounds.includes('foley-aria'), false);
  assert.equal(sounds.includes('foley-twang'), false);
});

async function follow(t: TestContext, fps: number, lag: number) {
  const { world, pad, table } = await machine(t);
  world.action('secondary');
  spendKicks(world);
  let due = Infinity;
  for (let frame = fps * 7; frame <= fps * 13.3; frame++) {
    until(world, frame / fps);
    if (pad().hot && due === Infinity) due = frame + Math.ceil(lag * fps);
    if (due === frame) {
      world.action('secondary');
      due = Infinity;
    }
  }
  until(world, 13.3);
  const state = table();
  if (!state?.puntAt) assert.fail('All three shots must return the extra kick');
  assert.equal(state.puntAt < 13.3, true);
  assert.equal(world.snapshot().kicks, 0);
  assert.equal(world.snapshot().show?.bounces, 0);
  assert.equal(world.boostUntil > state.puntAt, true);
  world.action('primary');
  assert.equal(world.snapshot().show?.stomp?.at, world.elapsed);
  return state.shots.map((shot) => shot.points);
}

void test('at 15 and 60 Hz a two hundred millisecond reaction can pot three or risk all three doubles', async (t) => {
  for (const fps of [15, 60]) {
    assert.deepEqual(await follow(t, fps, 0.2), [50, 100, 150]);
    assert.deepEqual(await follow(t, fps, 0.46), [150, 300, 450]);
  }
});

void test('recordings rewind before a real payout without borrowing the new camera speed or future scores', async (t) => {
  const { world, frame, table } = await machine(t);
  world.action('secondary');
  spendKicks(world);
  const frames = [];
  for (const at of [8.97, 10.72, 12.47]) {
    until(world, at - STEP);
    frames.push(frame());
    until(world, at);
    world.action('secondary');
    frames.push(frame());
  }
  until(world, 13.08);
  const before = frame();
  frames.push(before);
  while (!table()?.puntAt && world.elapsed < 13.3) world.step(STEP);
  const after = frame();
  frames.push(after);
  assert.equal(after.wreck.show?.pinball?.puntAt, after.time);
  assert.equal(
    (after.wreck.velocityY ?? 0) < (before.wreck.velocityY ?? 0),
    true,
  );
  const data = captureMotion({
    frames,
    events: world.drain(),
    duration: world.elapsed,
    contentVersion: 7,
  });
  const copy = restoreMotion(data.recording, data.motion);
  assert.deepEqual(copy.frames, frames);
  const edge = replayFrame(copy.frames, after.time - STEP / 2).wreck;
  assert.equal(edge?.velocityY, before.wreck.velocityY);
  assert.equal(edge?.show?.pinball?.puntAt, undefined);
  const previous = replayFrame(copy.frames, 10.719).wreck;
  assert.equal(previous?.show?.pinball?.shots.length, 1);
  assert.equal(copy.events.filter((e) => e.sound === 'foley-twang').length, 3);
});

void test('identical daily inputs give identical rolls and the biggest bank is paid once only on contact', async (t) => {
  const play = await machine(t),
    twin = await machine(t),
    idle = await machine(t);
  for (const { world } of [play, twin, idle]) {
    world.action('secondary');
    spendKicks(world);
  }
  for (const at of [8.99, 10.74, 12.49]) {
    for (const { world } of [play, twin, idle]) {
      until(world, at);
      if (world !== idle.world) world.action('secondary');
      until(world, at + 0.45);
    }
  }
  const gap = () => play.world.snapshot().havoc - idle.world.snapshot().havoc;
  assert.equal(gap(), 450);
  for (const { world } of [play, twin, idle]) until(world, 13.11);
  assert.equal(gap(), 900);
  assert.equal(play.table()?.puntAt, undefined);
  for (const { world } of [play, twin]) until(world, 14.6);
  assert.deepEqual(twin.world.snapshot(), play.world.snapshot());
  assert.deepEqual(twin.world.drain(), play.world.drain());
});

void test('pausing with a live double freezes the offer and the first real press after resume still works', async (t) => {
  const { game } = menu();
  const { world, frame, table } = await machine(t);
  world.action('secondary');
  spendKicks(world);
  until(world, 8.91);
  game.graphics = new GameRenderer(game.canvas, 1);
  game.graphics.ready = true;
  t.mock.method(game.graphics, 'draw', () => {});
  t.mock.method(game.graphics, 'event', () => {});
  game.screen = 'game';
  game.state = frame();
  game.physics = CrashWorld;
  game.crash = world;
  t.after(() => {
    game.crash = null;
    game.dispose();
  });
  game.pause(true);
  const frozen = world.elapsed;
  game.action('secondary');
  advanceFrame(game, 200);
  advanceFrame(game, 10_200);
  assert.equal(controlPair(game.state, false).secondary.disabled, true);
  assert.equal(table()?.shots.length, 0);
  assert.equal(world.elapsed, frozen);
  game.pause(false);
  assert.match(controlPair(game.state, false).secondary.detail, /150/);
  game.action('secondary');
  assert.equal(table()?.shots[0]?.banks, 2);
  assert.equal(table()?.shots[0]?.at, frozen);
});
