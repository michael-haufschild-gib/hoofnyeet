import assert from 'node:assert/strict';
import test from 'node:test';
import { GUT_PINS } from '../lib/game/catalogue/encores/offal';
import { initPhysics } from '../lib/game/crash';
import { replayFrame } from '../lib/game/replay';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { tumbleUntil, until } from './support/encore';

void test('loose organs travel with the chest, tear away at the moving tip, and play back without dragging a future prop into the shot', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 11, seed: 136 });
  t.after(() => wreck.dispose());
  const cut = (at: number) => {
    until(wreck, at);
    return {
      ...state,
      time: wreck.elapsed,
      sceneTime: wreck.elapsed,
      wreck: wreck.snapshot(),
    };
  };
  const early = cut(0.08);
  assert.equal(early.wreck.tumble?.reel, undefined);
  tumbleUntil(wreck, 2.61);
  const first = cut(2.65);
  const a = first.wreck.tumble?.reel;
  assert.ok(a && !a.snap && a.round === 0);
  assert.equal(a.xy.length, GUT_PINS * 2);
  const pins = a.xy.slice();
  const next = cut(2.65 + STEP * 5);
  const b = next.wreck.tumble?.reel;
  assert.ok(b && b.at === a.at);
  assert.notDeepEqual(b.xy, pins);
  const tape = [early, first, next];
  const between = (first.time + next.time) / 2;
  const mid = replayFrame(tape, between).wreck?.tumble?.reel;
  assert.ok(mid && !mid.snap);
  for (const [i, v] of pins.entries()) {
    assert.ok(Math.abs(mid.xy[i]! - (v + b.xy[i]!) * 0.5) < 0.0001);
  }
  assert.equal(
    replayFrame(tape, first.time - STEP).wreck?.tumble?.reel,
    undefined,
  );
  tumbleUntil(wreck, 6);
  const torn = cut(6);
  const end = torn.wreck.tumble?.reel;
  assert.ok(end?.snap && end.at === a.at);
  assert.equal(end.snap.x, end.xy.at(-2));
  assert.equal(end.snap.y, end.xy.at(-1));
  assert.ok(Math.hypot(end.snap.vx, end.snap.vy) > 1);
  assert.ok(Math.max(Math.abs(end.snap.vx), Math.abs(end.snap.vy)) <= 620);
  tumbleUntil(wreck, 8);
  const fresh = cut(8);
  const rope = fresh.wreck.tumble?.reel;
  assert.ok(rope && rope.round === 1 && rope.at > end.snap.at);
  tape.push(torn, fresh);
  const rewind = replayFrame(tape, fresh.time - STEP).wreck?.tumble?.reel;
  assert.deepEqual(rewind, end);
  assert.deepEqual(replayFrame(tape, between).wreck?.tumble?.reel, mid);
  assert.deepEqual(a.xy, pins);
});
