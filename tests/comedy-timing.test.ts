import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { PROGRAMME } from '../lib/game/crash/comedy/director';
import { sceneRate } from '../lib/game/data/motion-clock';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

function watch(t: TestContext) {
  const calls: number[] = [];
  for (const bit of PROGRAMME) {
    const play = bit.play;
    t.mock.method(bit, 'play', (a: Parameters<typeof play>[0]) => {
      calls.push(a.stage.elapsed);
      play(a);
    });
  }
  return calls;
}

void test('the audience gets one entrance at a time even in a jam, with room for each joke and every paid gesture', async (t) => {
  await initPhysics();
  const calls = watch(t);
  for (const finale of ['carriage', 'surgery', 'opera', 'billiards'] as const) {
    const { wreck: w, state } = drop({
      world: 'farm',
      version: 10,
      seed: 490,
      speed: 810,
      catches: 3,
      quality: 1,
      finale,
    });
    t.after(() => w.dispose());
    calls.length = 0;
    const hands: { at: number; played: number }[] = [];
    let tap = 0,
      next = 0,
      wall = 0;
    for (let i = 0; i < 25 / STEP; i++) {
      if (wall >= next) {
        const before = w.snapshot().show;
        w.action(tap++ % 2 ? 'secondary' : 'primary');
        const after = w.snapshot().show;
        if (
          after?.lastTap !== before?.lastTap ||
          after?.bank?.boosts !== before?.bank?.boosts
        )
          hands.push({ at: w.elapsed, played: calls.length });
        next += 0.24;
      }
      w.step(STEP);
      state.phaseTime = w.elapsed;
      wall += STEP / sceneRate(state);
      if (i % 4 === 1 && w.snapshot().settled) break;
    }
    const last = w.snapshot();
    assert.equal(last.settled, true);
    assert.equal(
      last.show?.bounces,
      10,
      'rapid hands still get all ten bounces',
    );
    assert.ok(last.show?.stomp?.strike?.points);
    const extra = calls.filter((x) => x < 12.6);
    assert.ok(
      extra.length >= 6 && extra.length <= 10,
      finale + ' extras: ' + extra.join(', '),
    );
    let prior = 0;
    for (const [index, at] of extra.entries()) {
      assert.ok(at - prior >= 1.02, 'no overlap between two unrelated acts');
      assert.ok(
        // A move between ticks can immediately follow a gag that has
        // already started. Only gestures made before the call have priority.
        hands.every((x) => x.played > index || at - x.at >= 0.26),
        'let a paid move kick in first',
      );
      prior = at;
    }
    assert.ok(wall < 13, 'short round with no forced wait');
  }
});

void test('a flying jaw still gets upright and stays readable between impacts', async (t) => {
  await initPhysics();
  const { wreck: w, state } = drop({
    version: 10,
    speed: 810,
    quality: 1,
    seed: 490,
  });
  t.after(() => w.dispose());
  let steady = 0,
    tilt = 0,
    poses = 0,
    travel = 0,
    direction = 0;
  for (let i = 0; i < 12 / STEP; i++) {
    if (i % 35 === 0) w.action(i % 70 === 0 ? 'primary' : 'secondary');
    w.step(STEP);
    state.phaseTime = w.elapsed;
    if (w.elapsed < 1.35) continue;
    const angle = w.head.rotation();
    const spin = Math.abs(w.head.angvel()) * sceneRate(state);
    if (spin < 7) steady++;
    if (Math.abs(angle) > 0.35) tilt++;
    if (Math.abs(angle) < 1.15) direction++;
    travel += spin * STEP;
    poses++;
  }
  assert.ok(
    steady > poses * 0.72,
    'only ' + steady + '/' + poses + ' under one turn per second',
  );
  assert.ok(direction > poses * 0.86, 'upside down or sideways for too long');
  assert.ok(tilt > poses * 0.18 && travel > 20, 'still alive');
});
