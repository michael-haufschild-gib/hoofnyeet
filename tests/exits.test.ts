import assert from 'node:assert/strict';
import test from 'node:test';
import { shrink, solid } from '../lib/game/effects/motion/exit';
import { Pour } from '../lib/game/effects/splatter/pour';
import { glassSplat, STAIN } from '../lib/game/effects/splatter/stain';

void test('a print on its way out gets smaller while its ink stays solid', () => {
  assert.equal(shrink(1), 1);
  assert.equal(solid(1), 1);
  let last = 1;
  for (let opacity = 0.95; opacity > 0; opacity -= 0.05) {
    assert.ok(shrink(opacity) < last, `${opacity}`);
    last = shrink(opacity);
    assert.equal(solid(opacity) === 1, opacity > 0.36, `${opacity}`);
  }
  assert.equal(solid(0), 0);
});

void test('no arm or drip of a drying stain is left behind as a hairline', () => {
  for (const seed of [3, 4711, 90210])
    for (let t = 0.4; t < 1.34; t += 0.02) {
      const pour = new Pour();
      glassSplat(pour, t, seed);
      for (let i = 0; i < pour.count * 4; i += 4) {
        const [x = 0, y = 0, u = 0, v = 0] = pour.path.slice(i, i + 4);
        const thick = Math.max(...pour.girth.slice(i, i + 2));
        assert.ok(
          thick >= 2 || Math.hypot(u - x, v - y) < 12,
          `${seed} at ${t}`,
        );
      }
    }
});

void test('a stain on the glass runs dry before its sheet is taken away', () => {
  const widest = (t: number, seed: number) => {
    const pour = new Pour();
    glassSplat(pour, t, seed);
    let radius = 0;
    for (let i = 0; i < pour.count; i++)
      radius = Math.max(radius, pour.girth[i * 4] ?? 0);
    return radius;
  };
  for (const seed of [3, 4711, 90210]) {
    assert.ok(widest(0.3, seed) > STAIN * 0.7);
    assert.ok(widest(1.34, seed) < 0.01);
  }
});
