import assert from 'node:assert/strict';
import test from 'node:test';
import { brakeAt } from '../lib/game/catalogue/encores/banking';
import { initPhysics } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import { STEP } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop } from './support/landing';

const drive = { version: 10, quality: 1, speed: 810 };

void test('after braking, nearby falling debris makes only the loose face flinch away', async (t) => {
  await initPhysics();
  function dropBesideHead(dx: number) {
    const { wreck: w } = drop(drive);
    t.after(() => w.dispose());
    while (w.elapsed < 20 && w.snapshot().show?.bank?.state === 'live')
      until(w, w.elapsed + 0.1);
    const brake = brakeAt(w.snapshot().show?.bank);
    assert.ok(Number.isFinite(brake));
    // Keep a live crowd while the pile settles. An unattended horse
    // can get the shoe before the next prop lands.
    until(w, brake + 0.14);
    w.action('secondary');
    until(w, brake + 1.03);
    const start = w.head.translation();
    // A floor-only prop, like a helmet. It hits the dirt next to the
    // face, never the jaw or the driver's pile.
    const p = w.spawn('cube', start.x * SCALE + dx, -16, 22, 22);
    p.body.collider(0).setCollisionGroups(0x00040008);
    p.body.setLinvel({ x: 0, y: 20 }, true);
    until(w, w.elapsed + 0.1);
    const shot = w.snapshot();
    assert.equal(shot.show?.stomp, undefined);
    assert.equal(p.scored, false);
    return {
      ribs: [shot.focusX, shot.focusY, shot.havoc],
      face: (w.head.translation().x - start.x) * SCALE,
      angle: w.head.rotation(),
    };
  }
  const left = dropBesideHead(-74);
  const right = dropBesideHead(74);
  const distant = dropBesideHead(600);
  assert.deepEqual(left.ribs, distant.ribs);
  assert.deepEqual(right.ribs, distant.ribs);
  assert.ok(left.face > distant.face + 19);
  assert.ok(right.face < distant.face - 19);
  assert.ok(left.angle > right.angle + 0.65);
});

void test('the boot takes the whole pony with it, even after the sole lifts', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(drive);
  t.after(() => w.dispose());
  for (let i = 0; i < 24 / STEP; i++) {
    if (i % 23 === 1) w.action(i % 46 === 1 ? 'primary' : 'secondary');
    w.step(STEP);
    if (i % 4 === 0 && w.snapshot().show?.stomp?.strike) break;
  }
  const hit = w.snapshot().show?.stomp?.strike;
  if (!hit) assert.fail('The real stomp never landed');
  const charge = w.snapshot().havoc;
  const jaw = w.head.translation();
  for (const delay of [0, 0.08, 0.35, 0.78, 1.1]) {
    until(w, hit.at + delay);
    const frame = w.snapshot();
    for (const b of frame.bodies) {
      const piece = w.pieces.get(b.id);
      if (!piece?.horse) continue;
      assert.equal(b.alpha, 0, `${b.part} reappeared after ${delay}s`);
      assert.equal(b.injury, undefined);
    }
    assert.equal(frame.carnage?.attachments.length, 0);
    assert.equal(frame.havoc, charge);
    assert.equal(frame.headId, w.head.handle);
    assert.deepEqual(w.head.translation(), jaw);
    assert.equal(w.head.isEnabled(), false);
    assert.equal(
      frame.carnage?.cues.some((c) => c.contact && c.at > hit.at),
      false,
    );
    assert.equal(frame.show?.stomp?.strike, hit);
  }
  assert.equal(w.focus, w.torso);
});

void test('the sole takes the pilot and copied faces even with another body driving', async (t) => {
  await initPhysics();
  for (const ability of ['eject', 'ghost', 'carbon', 'blackhole'] as const) {
    const { wreck: w } = drop({ ...drive, ability });
    t.after(() => w.dispose());
    let before = w.snapshot();
    for (let i = 0; i < 24 / STEP; i++) {
      if (i % 23 === 1) w.action(i % 46 === 1 ? 'primary' : 'secondary');
      w.step(STEP);
      if (i % 3) continue;
      const frame = w.snapshot();
      if (frame.show?.stomp?.strike) break;
      before = frame;
    }
    const receipt = w.snapshot().show?.stomp?.strike;
    if (!receipt) assert.fail(ability + ' missed the shoe');
    const pilot = before.bodies.find((b) => b.id === before.headId);
    if (!pilot) assert.fail('Lost the pilot');
    assert.equal(pilot.alpha, 1);
    assert.ok(Math.abs(pilot.x - receipt.x) < 90, ability + ' missed the jaw');
    if (ability === 'eject') assert.equal(before.headId, before.focusId);
    const position = w.head.translation();
    until(w, receipt.at + 0.89);
    const frame = w.snapshot();
    assert.deepEqual(w.head.translation(), position, ability);
    assert.equal(
      frame.carnage?.cues.some(
        (c) => c.at > receipt.at && c.bodyId === frame.headId && c.contact,
      ),
      false,
    );
    assert.equal(frame.carnage?.attachments.length, 0);
    for (const b of frame.bodies)
      if (b.id === frame.headId || /(head|torso|tail)$/i.test(b.part))
        assert.equal(b.alpha, 0, b.part);
    assert.equal(pilot.alpha, 1, 'changed an earlier pose');
  }
});
