import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { HOME_TEAM } from '../lib/game/catalogue/crew';
import { WORLDS, type WorldId } from '../lib/game/content';
import { wreck, until, spendKicks } from './support/encore';

void test('each host deploys a different hand-drawn physics prop and never consumes a call on cooldown', async () => {
  await initPhysics();
  const cargo: Record<WorldId, string> = {
    farm: 'panicEgg',
    candy: 'frosty',
    carnival: 'beachBall',
    office: 'stamp',
    moon: 'wedge',
    afterlife: 'soap',
    reef: 'stopper',
    feast: 'butter',
    jurassic: 'truffle',
    opera: 'rose',
    gut: 'pill',
    clock: 'alarm',
    glue: 'squeezer',
    chapel: 'tiers',
    vault: 'aorta',
    radio: 'mic',
    hatchery: 'spur',
    uranus: 'corn',
    morgue: 'gelato',
    flume: 'duckfloat',
    aviary: 'urn',
    crypt: 'lastwill',
    noon: 'canbeans',
    nebula: 'butterpat',
  };
  for (const { id } of WORLDS) {
    const c = wreck(id, 2);
    try {
      c.action('secondary');
      assert.equal(c.snapshot().abilityReady, false);
      assert.equal(c.snapshot().show?.calls, 0);
      until(c, 1.05);
      const before = c.snapshot();
      c.action('secondary');
      const first = c.snapshot();
      const friend = HOME_TEAM[id];
      assert.equal(first.show?.lastCall?.friend, friend);
      assert.equal(first.show?.calls, 1);
      assert.equal(first.show?.waiting.length, 1);
      assert.equal(before.show?.waiting.length, 2);
      // Some scenery shares a passenger's sprite, e.g. the Aviary urn.
      // Inspect this delivery by its physics handles, not an old prop.
      const onStage = new Set(before.bodies.map((body) => body.id));
      const delivery = first.bodies.filter((body) => !onStage.has(body.id));
      const member = delivery.find((b) => b.part === friend);
      const props = delivery.filter((b) => b.part === cargo[id]);
      const prop = props[0];
      if (!member || !prop) assert.fail(`Missing rider or cargo in ${id}`);
      assert.equal(first.show?.lastCall?.bodyId, member.id);
      assert.equal(c.pieces.get(member.id)?.activated, true);
      for (const carried of props)
        assert.equal(c.pieces.get(carried.id)?.activated, true, id);
      assert.equal(first.havoc, before.havoc, 'no contact yet');
      for (let tap = 0; tap < 12; tap++) c.action('secondary');
      assert.equal(c.snapshot().show?.calls, 1);
      assert.equal(
        c.drain().filter((e) => e.sound === 'go-' + friend).length,
        1,
      );
      until(c, 1.27);
      assert.notEqual(
        c.snapshot().bodies.find((b) => b.id === prop.id)?.y,
        prop.y,
      );
      until(c, 2.6);
      c.action('secondary');
      assert.equal(c.snapshot().show?.calls, 2);
      assert.equal(c.snapshot().show?.waiting.length, 0);
    } finally {
      c.dispose();
    }
  }
});

void test('accurate beats after all kicks propel real bodies once and perfect timing brings a volunteer', async () => {
  await initPhysics();
  const c = wreck('farm', 0);
  try {
    spendKicks(c);
    until(c, 1.52);
    const early = c.snapshot();
    c.action('primary');
    assert.equal(c.snapshot().havoc, early.havoc);
    assert.equal(c.snapshot().show?.lastTap?.grade, 'early');
    until(c, 2.4);
    const before = c.snapshot();
    for (let i = 0; i < 20; i++) c.action('primary');
    const hit = c.snapshot();
    assert.equal(hit.show?.lastTap?.grade, 'perfect');
    assert.equal(hit.show?.perfect, 1);
    assert.equal(hit.show?.bounces, 1);
    assert.equal(hit.show?.waiting.length, 1);
    assert.equal(before.show?.waiting.length, 0);
    assert.ok(hit.havoc > before.havoc);
    assert.equal(hit.focusX, before.focusX);
    assert.ok(c.focus.linvel().x >= 12);
    assert.ok(c.focus.linvel().y < -6);
    assert.equal(c.drain().filter((e) => e.sound === 'whoop').length, 1);
    until(c, 4.42);
    c.action('primary');
    const good = c.snapshot();
    assert.equal(good.show?.lastTap?.grade, 'good');
    assert.equal(good.show?.bounces, 2);
    assert.equal(good.show?.perfect, 1);
    assert.equal(hit.show?.lastTap?.grade, 'perfect');
    assert.equal(hit.show?.bounces, 1);
  } finally {
    c.dispose();
  }
});

void test('cargo can actually hit the boss the pony left behind, even off camera', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    const c = wreck(id, 6, true);
    try {
      // Isolate the machine so an unrelated collision cannot earn a hit.
      for (const p of c.pieces.values()) if (!p.boss && !p.horse) c.retire(p);
      for (const p of c.pieces.values())
        if (p.horse)
          p.body.setTranslation(
            { x: p.body.translation().x + 130, y: p.body.translation().y },
            true,
          );
      c.action('secondary');
      until(c, 0.61);
      assert.equal(c.snapshot().bossHits, 0, id);
      c.action('secondary');
      const before = c.snapshot();
      assert.equal(before.bossHits, 0);
      const target = before.show?.lastCall?.bossId;
      if (target === undefined) assert.fail(`Missing delivery target in ${id}`);
      assert.equal(c.pieces.get(target)?.boss, true, id);
      until(c, 1.27);
      const struck = c.snapshot();
      assert.ok(struck.bossHits > 0, id);
      assert.equal(before.bossHit, undefined);
      const receipt = struck.bossHit;
      if (!receipt) assert.fail('Missing contact receipt in ' + id);
      assert.ok(receipt.at > before.time && receipt.at <= struck.time, id);
      assert.equal(receipt.id, target);
      assert.equal(receipt.hits, struck.bossHits);
      const host = c.pieces.get(target);
      const horse = [...c.pieces.values()].find((part) => part.horse);
      if (!host || !horse) assert.fail('Missing machine or rider');
      const at = host.body.translation();
      horse.body.setTranslation({ x: at.x - 1.7, y: at.y }, true);
      horse.body.setLinvel({ x: 18, y: 0 }, true);
      horse.activated = true;
      until(c, 1.4);
      const later = c.snapshot();
      assert.ok(later.bossHits > struck.bossHits, id);
      assert.equal(later.bossHit?.hits, later.bossHits);
      assert.equal(struck.bossHit?.hits, struck.bossHits);
      assert.ok((later.bossHit?.at ?? 0) > receipt.at, id);
    } finally {
      c.dispose();
    }
  }
});

void test('six calls plus every beat produce a finite deterministic wreck with bounded bodies', async () => {
  await initPhysics();
  function perform() {
    const c = wreck('moon', 6, true);
    try {
      c.action('secondary');
      spendKicks(c);
      for (let i = 0; i < 7; i++) {
        until(c, 2.4 + i * 1.75);
        c.action('primary');
        c.action('secondary');
        assert.ok(c.pieces.size <= 80);
        if (i === 2) assert.equal(c.snapshot().show?.lastCall?.stampede, true);
      }
      const last = c.snapshot();
      assert.equal(last.show?.bounces, 7);
      assert.ok((last.show?.calls ?? 0) >= 6);
      for (let i = 13; i < 54; i++) {
        until(c, i);
        c.action('primary');
        c.action('secondary');
        if (c.snapshot().settled) break;
      }
      const final = c.snapshot();
      assert.equal(final.settled, true);
      assert.equal(final.show?.bounces, 7);
      assert.ok(
        final.bodies.every((b) => Number.isFinite(b.x + b.y + b.angle)),
      );
      assert.ok(c.pieces.has(c.focus.handle));
      assert.ok((final.show?.calls ?? Infinity) <= 8);
      return final;
    } finally {
      c.dispose();
    }
  }
  assert.deepEqual(perform(), perform());
});

void test('a missed jump cannot run the airborne encore', async () => {
  await initPhysics();
  const c = wreck('farm', 3, false, true);
  try {
    spendKicks(c);
    c.action('secondary');
    until(c, 2.4);
    c.action('primary');
    c.action('secondary');
    assert.equal(c.snapshot().show, undefined);
    assert.ok(!c.snapshot().bodies.some((b) => b.part === 'eggatha'));
  } finally {
    c.dispose();
  }
});

void test('an early tap after a good rebound cannot reopen the same beat on the way down', async () => {
  await initPhysics();
  const c = wreck('farm', 0);
  try {
    spendKicks(c);
    for (let i = 0; i < 7; i++) {
      for (const offset of [-0.35, -0.025, 0.3]) {
        until(c, 2.4 + i * 1.75 + offset);
        c.action('primary');
      }
      assert.equal(
        c.snapshot().show?.bounces,
        i + 1,
        'one physical bounce per beat',
      );
    }
  } finally {
    c.dispose();
  }
});

void test('rushing the same beat twice keeps a bounce available but cannot collect a perfect or a volunteer', async () => {
  await initPhysics();
  const c = wreck('farm', 0);
  try {
    spendKicks(c);
    for (const at of [1.12, 1.61, 2.4]) {
      until(c, at);
      c.action('primary');
    }
    const rushed = c.snapshot();
    assert.equal(rushed.show?.lastTap?.grade, 'good');
    assert.equal(rushed.show?.perfect, 0);
    assert.equal(rushed.show?.bounces, 1);
    assert.equal(rushed.show?.volunteers, 0);
    until(c, 4.15);
    c.action('primary');
    const patient = c.snapshot();
    assert.equal(patient.show?.lastTap?.grade, 'perfect');
    assert.equal(patient.show?.volunteers, 1);
    assert.equal(patient.show?.bounces, 2);
    assert.equal(rushed.show?.perfect, 0);
  } finally {
    c.dispose();
  }
});
