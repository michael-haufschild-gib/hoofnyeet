import test from 'node:test';
import assert from 'node:assert/strict';
import { impactStage } from './support/impact-stage';
import { initPhysics } from '../lib/game/crash';
import { land, STEP, act } from '../lib/game/simulation';
import { drop } from './support/landing';

void test('pressure is paid once on the solver tick, with no hay exploding over a bite or before a landing', async (t) => {
  await initPhysics();
  const { game, fx, draw } = impactStage(t);
  Object.assign(game, { reactive: true, phase: 'runup', contentVersion: 10 });
  act(game, 'primary');
  act(game, 'secondary');
  act(game, 'secondary');
  const bite = game.events.at(-1);
  if (!bite || bite.sound !== 'teethchomp') assert.fail('Missing bite');
  fx.event(bite, false, false);
  assert.equal(fx.shakeAt(0), 0);
  assert.equal(draw(0.08).length, 0);
  game.phase = 'flight';
  land(game);
  const ground = game.events.at(-1);
  if (!ground || ground.kind !== 'land') assert.fail('Missing land');
  fx.event(ground, false, false);
  assert.equal(fx.shakeAt(0.08), 0);
  assert.equal(draw(0.15).length, 0);
  const { wreck } = drop({ version: 10, catches: 1 });
  t.after(() => wreck.dispose());
  const readings = new Map<number, number>();
  for (let i = 0; i < 1600 && readings.size < 3; i++) {
    if (i % 51 === 25) wreck.action('primary');
    wreck.step(STEP);
    for (const e of wreck.drain()) {
      const hit = e.carnage?.contact;
      if (!hit) continue;
      fx.reset();
      fx.event(e, false, false);
      readings.set(hit.grade, fx.shakeAt(e.time ?? 0));
    }
  }
  assert.equal(readings.size, 3);
  const scrape = readings.get(1) ?? 0,
    slam = readings.get(2) ?? 0,
    burst = readings.get(3) ?? 0;
  assert.ok(scrape > 0 && slam > scrape * 2 && burst > slam * 1.55);
});
