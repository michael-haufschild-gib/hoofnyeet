import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { STOMP_READY, STOMP_WINDUP } from '../lib/game/catalogue/crash-show';
import { createGame, STEP, type GameState } from '../lib/game/simulation';
import { replayFrame } from '../lib/game/replay';

function frame(c: CrashWorld) {
  const state = createGame();
  state.contentVersion = 7;
  state.phase = 'landing';
  state.time = 20 + c.elapsed;
  return { ...state, wreck: c.snapshot() };
}

function held(before: GameState, after: GameState) {
  const sample = replayFrame([before, after], (before.time + after.time) / 2);
  assert.equal(sample.wreck?.velocityX, before.wreck?.velocityX);
  assert.equal(sample.wreck?.velocityY, before.wreck?.velocityY);
  assert.equal(sample.wreck?.havoc, before.wreck?.havoc);
  assert.deepEqual(sample.wreck?.show?.stomp, before.wreck?.show?.stomp);
}

void test('slow replay preserves camera momentum until windup, dive and wallop each arrive', async () => {
  await initPhysics();
  const game = createGame();
  game.contentVersion = 7;
  game.crew = boardingOrder('farm', 123);
  game.launched = true;
  const c = new CrashWorld(game);
  try {
    for (const at of [8, 8.5, 9]) {
      while (c.elapsed + 1e-8 < at) c.step(STEP);
      c.action('primary');
    }
    c.action('secondary');
    while (c.elapsed + 1e-8 < STOMP_READY - STEP) c.step(STEP);
    c.possess(c.spawn('helmet', 20000, -550, 60, 45, true).body);
    c.focus.setLinvel({ x: 30, y: 0 }, true);
    const before = frame(c);
    c.step(STEP);
    c.action('primary');
    const launch = frame(c);
    held(before, launch);
    for (let n = 1; n < Math.round(STOMP_WINDUP / STEP); n++) c.step(STEP);
    const tuck = frame(c);
    c.step(STEP);
    const dive = frame(c);
    held(tuck, dive);
    let low = dive;
    for (let n = 0; n < 240; n++) {
      c.step(STEP);
      const sample = frame(c);
      if (sample.wreck.show?.stomp?.strike) {
        held(low, sample);
        assert.ok(sample.wreck.havoc > low.wreck.havoc);
        return;
      }
      low = sample;
    }
    assert.fail('expected a physical strike during recording');
  } finally {
    c.dispose();
  }
});
