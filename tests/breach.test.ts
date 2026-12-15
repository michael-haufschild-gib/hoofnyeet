import test from 'node:test';
import assert from 'node:assert/strict';
import { rupturePose } from '../lib/game/effects/motion/rupture';

void test('one screen break follows the real blast into frame, clears the room and always lets the course settle', () => {
  const world = { x: 80, y: 0, scale: { x: 0.5, y: 0.5 } };
  const frame = { world, w: 320, h: 640 };
  const hit = { x: 120, y: 800, age: 0 };
  assert.equal(rupturePose(frame, hit, true), undefined);
  assert.equal(rupturePose(frame, { ...hit, age: -0.01 }, false), undefined);
  const impact = rupturePose(frame, hit, false);
  assert.equal(impact?.x, 140 / 320);
  assert.equal(impact?.y, 400 / 640);
  for (const age of [0.42, 0.55, 0.77, 0.95]) {
    const middle = rupturePose(
      frame,
      { ...hit, x: 9000, y: -2000, age },
      false,
    );
    if (!middle) assert.fail();
    assert.ok(
      Math.abs(middle.x - 0.5) < 0.05 && Math.abs(middle.y - 0.5) < 0.05,
    );
    assert.ok(middle.size > 0.45 && middle.size < 1.1);
  }
  assert.equal(rupturePose(frame, { ...hit, age: 1.51 }, false), undefined);
  assert.equal(rupturePose(frame, { ...hit, age: 0.49 }, true), undefined);
  assert.deepEqual(impact, rupturePose(frame, hit, false));
});
