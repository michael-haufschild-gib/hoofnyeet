import assert from 'node:assert/strict';
import test from 'node:test';
import { PHYSICS, jumpTarget } from '../lib/game/simulation';
import { GOLD_RADIUS } from '../lib/game/catalogue/encores/runway';
import { jumpRail } from '../app/arcade/in-field/approach';

void test('the moving eye touches the actual green edges and only promises attainable gold', () => {
  for (let speed = PHYSICS.minSpeed; speed <= PHYSICS.maxSpeed; speed++) {
    const gate = jumpTarget({ speed, x: 0 });
    const start = jumpRail(gate.start, gate);
    const end = jumpRail(gate.end, gate);
    assert.ok(Math.abs(start.eye - start.green.left) < 1e-7);
    assert.ok(Math.abs(end.eye - start.green.left - start.green.width) < 1e-7);
    assert.equal(jumpRail(gate.start - speed * 1.6, gate).eye, 0);
    assert.equal(jumpRail(gate.end + speed * 1.6, gate).eye, 1);
    const gold = start.gold;
    if (!gold) {
      assert.ok(gate.center - GOLD_RADIUS >= gate.end);
      continue;
    }
    assert.ok(
      gold.left >= start.eye && gold.left + gold.width <= end.eye + 1e-7,
    );
    assert.ok(gold.width > 0);
    if (gate.center < gate.end) {
      const ideal = jumpRail(gate.center, gate);
      assert.ok(ideal.eye >= gold.left && ideal.eye <= gold.left + gold.width);
    }
  }
});
