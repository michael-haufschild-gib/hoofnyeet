import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { emergency } from '../lib/game/crash/comedy/acts/ambulance';
import { encore } from '../lib/game/crash/comedy/acts/bill';
import { point } from '../lib/game/crash/comedy/act';
import { matinee } from './support/act';

void test('the wagon ploughs through clutter, runs over the patient then loses a wheel', async (t) => {
  await initPhysics();
  const { a, actor, stage, log, until, dispose } = matinee();
  t.after(dispose);
  a.toss('drum', { x: -243, y: -47 }, 106, [0, 0]);
  emergency(a, true);
  const truck = actor('fireWagon');
  if (!truck) assert.fail('driver absent');
  const original = point(truck);
  until(0.13);
  assert.ok(point(truck).x > original.x + 129);
  assert.ok(point(truck).x < -240);
  assert.ok(!actor('fireGoose'));
  until(0.39);
  assert.ok(actor('fireGoose'));
  const mark = log.sketches?.find((c) => c.effect === 'treads');
  if (!mark) assert.fail('no collision');
  assert.equal(mark.sockets[0], stage.focus.handle);
  assert.ok(mark.at >= 0.18 && mark.at < 0.35);
  assert.ok(point(truck).x > stage.focus.translation().x * 40);
  assert.ok(!actor('swimring'));
  until(0.54);
  assert.ok(actor('swimring'));
  assert.ok(!truck.body.collider(0).isSensor());
  assert.ok(log.events.some((e) => e.sound === 'squish'));
});

void test('a genuine miss has no tyre tracks or phantom driver', async (t) => {
  await initPhysics();
  const { a, actor, stage, log, until, dispose } = matinee();
  t.after(dispose);
  emergency(a);
  stage.focus.setLinvel({ x: 84, y: -1 }, true);
  until(0.86);
  assert.ok(actor('fireWagon'));
  assert.equal(actor('fireGoose'), undefined);
  assert.ok(!log.sketches?.some((c) => c.effect === 'mince'));
});

void test('a piano falls under gravity at a fixed address and only gives up its teeth on impact', async (t) => {
  await initPhysics();
  const { a, actor, stage, log, until, dispose } = matinee();
  t.after(dispose);
  encore(a);
  const instrument = actor('piano');
  if (!instrument) assert.fail('missing piano');
  const first = point(instrument);
  stage.focus.setLinvel({ x: 24, y: 0 }, true);
  until(0.21);
  assert.ok(Math.abs(first.x - point(instrument).x) < 3);
  assert.ok(first.y + 180 < point(instrument).y);
  assert.equal(actor('teeth'), undefined);
  until(0.45);
  assert.ok(actor('teeth'));
  assert.equal(log.events.filter((e) => e.sound === 'piano').length, 1);
  assert.ok(stage.focus.translation().x > 7);
});
