import test from 'node:test';
import assert from 'node:assert/strict';
import { controlPair } from '../app/arcade/pads';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { createGame, STEP } from '../lib/game/simulation';
import { wreck, until, spendKicks } from './support/encore';

function right(c: CrashWorld) {
  return controlPair(
    { ...createGame(), phase: 'landing', wreck: c.snapshot() },
    false,
  ).secondary;
}

void test('the singer gives two distinct audible and visible count-ins, accepting one honk per cue', async () => {
  await initPhysics();
  const c = wreck('farm', 0);
  try {
    c.action('secondary');
    until(c, 9.8);
    const before = c.snapshot();
    assert.equal(right(c).disabled, true);
    until(c, 9.95);
    assert.deepEqual(right(c), {
      icon: 'honk',
      label: 'HONK BACK',
      detail: 'Wait for green',
      hot: false,
      disabled: false,
    });
    until(c, 10.4);
    assert.equal(right(c).hot, true);
    const score = c.snapshot().havoc;
    for (let i = 0; i < 12; i++) c.action('secondary');
    const first = c.snapshot();
    assert.equal(first.havoc, score);
    assert.equal(first.show?.duet?.first?.hit, true);
    assert.deepEqual(before.show?.duet, {});
    assert.equal(right(c).disabled, true);
    until(c, 11.8);
    assert.equal(right(c).hot, true);
    c.action('secondary');
    assert.equal(c.snapshot().show?.duet?.second?.hit, true);
    assert.equal(first.show?.duet?.second, undefined);
    until(c, 12.42);
    const events = c.drain().filter((e) => e.sound?.startsWith('foley-'));
    assert.deepEqual(
      events.map((e) => e.sound),
      ['foley-aria', 'foley-reply', 'foley-aria', 'foley-reply'],
    );
    const [low, , high] = events;
    assert.equal(low?.value, 1);
    assert.equal(high?.value, 2);
    assert.equal(Math.abs((low?.time ?? 0) + 0.545 - 10.4) < STEP, true);
    assert.equal(Math.abs((high?.time ?? 0) + 0.545 / 1.2 - 11.8) < STEP, true);
  } finally {
    c.dispose();
  }
});

void test('the same press can answer and fire an ability or call a guest', async () => {
  await initPhysics();
  const c = wreck('farm', 2);
  try {
    until(c, 10.4);
    assert.equal(right(c).label, 'SPRING-LOADED SPINE');
    assert.equal(right(c).detail, 'Also honk!');
    c.action('secondary');
    assert.equal(c.snapshot().show?.duet?.first?.hit, true);
    assert.equal(c.snapshot().abilityReady, false);
    until(c, 11.8);
    assert.match(right(c).label, /^CALL /u);
    c.action('secondary');
    assert.equal(c.snapshot().show?.duet?.second?.hit, true);
    assert.equal(c.snapshot().show?.calls, 1);
  } finally {
    c.dispose();
  }
});

function sing(backAt: number, bounceAt: number) {
  const c = wreck('farm', 0);
  try {
    spendKicks(c);
    until(c, backAt);
    c.action('secondary');
    until(c, 10.4);
    c.action('secondary');
    until(c, 11.8);
    c.action('secondary');
    until(c, bounceAt);
    const before = c.snapshot();
    c.action('primary');
    const after = c.snapshot();
    until(c, bounceAt + 0.2);
    return {
      before,
      after,
      later: c.snapshot(),
      events: c.drain().map((e) => e.sound),
    };
  } finally {
    c.dispose();
  }
}

void test('two good replies plus the last rebound knock loose a moving Rapier jaw without free points', async () => {
  await initPhysics();
  const { before, after, later, events } = sing(10.4, 12.9);
  assert.equal(before.show?.duet?.bite, undefined);
  const jaw = after.bodies.find((p) => p.part === 'teeth');
  if (!jaw) assert.fail('No travelling dentures');
  assert.equal(after.show?.duet?.bite?.bodyId, jaw.id);
  assert.equal(after.show?.duet?.bite?.at, after.time);
  assert.equal(after.havoc - before.havoc, 100);
  const moved = later.bodies.find((b) => b.id === jaw.id);
  if (!moved) assert.fail('Missing dentures after contact');
  assert.notEqual(moved.x, jaw.x);
  assert.equal(events.filter((id) => id === 'foley-gargle').length, 1);
});

void test('mashing during the count-in flubs that note and costs the extra lift, leaving the normal bounce', async () => {
  await initPhysics();
  const early = sing(10, 12.9);
  assert.equal(early.before.show?.duet?.first?.hit, false);
  assert.equal(early.before.show?.duet?.second?.hit, true);
  assert.equal(early.after.show?.bounces, 1);
  assert.equal(early.after.show?.duet?.bite, undefined);
  assert.equal(early.events.filter((id) => id === 'foley-flub').length, 1);
  const good = sing(10.4, 12.9);
  assert.equal(
    (good.after.velocityY ?? 0) < (early.after.velocityY ?? 0),
    true,
  );
  const missed = sing(10.4, 12.4);
  assert.equal(missed.after.show?.duet?.bite, undefined);
  assert.equal(missed.events.includes('foley-gargle'), false);
});

void test('missed trampoline keeps its old stage and never invites a reply', async () => {
  await initPhysics();
  const c = wreck('farm', 0, false, true);
  try {
    until(c, 11.8);
    assert.equal(c.snapshot().show, undefined);
    assert.equal(
      c.drain().some((e) => e.sound === 'foley-aria'),
      false,
    );
    assert.notEqual(right(c).icon, 'honk');
  } finally {
    c.dispose();
  }
});
