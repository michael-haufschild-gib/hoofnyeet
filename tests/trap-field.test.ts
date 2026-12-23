import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import { gatherParts, portalKick } from '../lib/game/crash/encores/lift';
import {
  FIELD_RADIUS,
  PORTAL_RELEASE,
  fieldPressure,
} from '../lib/game/data/trap-field';
import { CATASTROPHES } from '../lib/game/catalogue/catastrophes';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

async function rider(t: TestContext) {
  await initPhysics();
  const { wreck } = drop({ version: 11 });
  t.after(() => wreck.dispose());
  const body = wreck.focus;
  const at = body.translation();
  return { wreck, body, at };
}

void test('tractor lift ends at the last visible turn of the spiral', async (t) => {
  const { wreck, body, at } = await rider(t);
  const rest = body.linvel();
  const distant = { x: at.x + FIELD_RADIUS / SCALE + 0.01, y: at.y };
  gatherParts(wreck, distant, 0.4, STEP);
  assert.deepEqual(body.linvel(), rest);
  gatherParts(wreck, at, 1.7, STEP);
  assert.deepEqual(body.linvel(), rest);
  gatherParts(wreck, at, 0.4, STEP);
  assert.equal(body.linvel().x, rest.x);
  assert.ok(body.linvel().y < rest.y);
  assert.ok(rest.y - body.linvel().y < 2 * STEP * wreck.world.gravity.y);
});

void test('a portal bends the arc without teleporting a single joint or firing outside the ring', async (t) => {
  const { wreck, body, at } = await rider(t);
  const parts = Array.from(wreck.connectedBodies().values(), (b) => ({
    b,
    pos: b.translation(),
    v: b.linvel(),
    turn: b.angvel(),
  }));
  assert.ok(parts.length > 1);
  assert.equal(portalKick(wreck, { x: at.x + 6, y: at.y }, 1), false);
  const before = body.linvel();
  assert.equal(portalKick(wreck, at, 1), true);
  const dx = body.linvel().x - before.x;
  const dy = body.linvel().y - before.y;
  assert.ok(dx > 0 && dy < 0);
  for (const { b, pos, v, turn } of parts) {
    assert.deepEqual(b.translation(), pos);
    assert.equal(b.angvel(), turn);
    assert.ok(Math.abs(b.linvel().x - v.x - dx) < 1e-4);
    assert.ok(Math.abs(b.linvel().y - v.y - dy) < 1e-4);
  }
});

void test('the recorded ring follows the real machine until it releases the rider', async () => {
  await initPhysics();
  for (const [world, kind] of [
    ['clock', 'portal'],
    ['moon', 'tractor'],
  ] as const) {
    const disaster = CATASTROPHES[world].findIndex((c) => c.mechanism === kind);
    const spec = CATASTROPHES[world][disaster];
    if (!spec) assert.fail('Missing test machine');
    for (const version of [11, 10]) {
      const { wreck } = drop({
        world,
        version,
        ability: world === 'clock' ? 'ghost' : 'dynamite',
        quality: 1,
        speed: 298,
        catches: 0,
        impact: { vx: 650, vy: 302, disaster },
      });
      try {
        while (wreck.elapsed < spec.beat + PORTAL_RELEASE - STEP)
          wreck.step(STEP);
        const held = wreck.snapshot();
        const field = held.field;
        if (version === 10) {
          assert.equal(field, undefined);
          continue;
        }
        assert.equal(field?.kind, kind);
        assert.equal(
          held.bodies.find((b) => b.id === field?.id)?.part,
          spec.trap,
        );
        assert.equal(fieldPressure(kind, PORTAL_RELEASE), 1);
        const start = wreck.focus.translation();
        wreck.step(STEP);
        const end = wreck.focus.translation();
        assert.ok(Math.hypot(start.x - end.x, start.y - end.y) * SCALE < 40);
        while (wreck.elapsed < spec.beat + 1.6) wreck.step(STEP);
        assert.equal(wreck.snapshot().field, undefined);
        assert.equal(held.field?.kind, kind);
      } finally {
        wreck.dispose();
      }
    }
  }
});
