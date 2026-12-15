import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { brakeAt } from '../lib/game/catalogue/encores/banking';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

void test('a haunted piano cannot restart the motor underneath the final heap', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    version: 9,
    world: 'feast',
    ability: 'spring',
    passives: ['piano', 'ghostly', 'pepper'],
    seed: 551959,
    speed: 310,
    quality: 0.97,
  });
  t.after(() => wreck.dispose());
  let pile = 0;
  for (let i = 0; i < 22 / STEP; i++) {
    if (i % 19 === 0) wreck.action('primary');
    if (i % 24 === 0) wreck.action('secondary');
    wreck.step(STEP);
    if (i % 6 !== 5) continue;
    const frame = wreck.snapshot();
    if (frame.time > brakeAt(frame.show?.bank) + 0.18) {
      assert.ok(wreck.boostUntil < frame.time, 'unpaid burst at ' + frame.time);
    }
    if (frame.show?.stomp && !pile) {
      pile = frame.bodies.filter(
        (p) =>
          Math.abs(p.x - frame.focusX) < 243 &&
          p.y > -440 &&
          p.y < 40 &&
          Math.max(p.w, p.h) > 45,
      ).length;
    }
    if (frame.settled) break;
  }
  assert.ok(pile >= 7, 'waiting under just ' + pile + ' props');
  assert.ok(wreck.snapshot().show?.stomp?.strike);
});

void test('a poorly launched ghost gets unstuck even in a cabinet on top of another character', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    version: 9,
    world: 'office',
    ability: 'ghost',
    passives: ['ghostly', 'balloon', 'trifle'],
    seed: 719637,
    quality: 0.19,
    speed: 310,
  });
  t.after(() => wreck.dispose());
  let front = 0,
    stuck = 0,
    worst = 0;
  for (let i = 0; i < 1800; i++) {
    wreck.step(STEP);
    if (i % 6 !== 5) continue;
    const s = wreck.snapshot();
    if (s.show?.bank?.state !== 'live') break;
    if (s.focusX > front + 8) {
      front = s.focusX;
      stuck = 0;
    } else worst = Math.max(worst, ++stuck);
  }
  assert.ok(worst < 20, 'no progress for ' + worst / 20 + ' seconds');
});
