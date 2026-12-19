import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { HOME_TEAM } from '../lib/game/catalogue/crew';
import type { WorldId } from '../lib/game/content';
import { createGame, STEP } from '../lib/game/simulation';
import { replayFrame } from '../lib/game/replay';
import { drop } from './support/landing';
import { spendKicks, until, wreck } from './support/encore';

function open(world: WorldId, passengers = 1) {
  const crash = wreck(world, passengers);
  crash.action('secondary');
  spendKicks(crash);
  return crash;
}

function take(crash: CrashWorld, when: number, pad: 'primary' | 'secondary') {
  until(crash, when);
  crash.action(pad);
}

function pose(crash: CrashWorld) {
  const game = createGame();
  game.phase = 'landing';
  game.time = 12 + crash.elapsed;
  game.wreck = crash.snapshot();
  return game;
}

const leads: WorldId[] = ['candy', 'office', 'moon', 'feast', 'opera', 'gut'];
const follows: WorldId[] = [
  'farm',
  'afterlife',
  'carnival',
  'reef',
  'jurassic',
  'clock',
];

void test('each guest can swing the actual wreck once on its own side of a perfect bounce', async () => {
  await initPhysics();
  for (const id of [...leads, ...follows]) {
    const c = open(id);
    try {
      const lead = leads.includes(id);
      take(c, lead ? 2.1 : 2.4, lead ? 'secondary' : 'primary');
      until(c, lead ? 2.4 : 2.6);
      const before = c.snapshot();
      c.action(lead ? 'primary' : 'secondary');
      const joined = c.snapshot();
      const step = joined.show?.polka;
      if (!step) assert.fail(id + ' did not dance');
      assert.equal(step.friend, HOME_TEAM[id]);
      assert.equal(step.bodyId, joined.show?.lastCall?.bodyId);
      assert.equal(step.leadId, joined.focusId);
      assert.equal(step.chain, 1);
      assert.equal(joined.havoc - before.havoc, lead ? 400 : 300);
      assert.equal(joined.bossHits, before.bossHits);
      assert.equal(joined.show?.perfect, 1);
      assert.equal(joined.show?.calls, 1);
      assert.equal(before.show?.polka, null);
      assert.equal(joined.show?.volunteers, Number(lead));
      for (let i = 0; i < 8; i++) {
        c.action('secondary');
        c.action('primary');
      }
      assert.equal(c.snapshot().havoc, joined.havoc);
      assert.equal(c.snapshot().show?.polka, step);
      c.step(STEP);
      assert.ok(
        c.connectedBodies().has(step.bodyId),
        'partner is attached during the swing',
      );
      const rider = c.pieces.get(step.bodyId);
      if (!rider) assert.fail('Lost ' + step.friend);
      const start = rider.body.translation();
      until(c, 3.05);
      assert.ok(
        Math.hypot(
          rider.body.translation().x - start.x,
          rider.body.translation().y - start.y,
        ) > 1,
      );
      until(c, 3.6);
      assert.equal(c.connectedBodies().has(step.bodyId), false);
      assert.ok(c.snapshot().bodies.length <= 80);
    } finally {
      c.dispose();
    }
  }
});

void test('good bounces, stale or backwards pairs and accidental volunteers still play without a Polka', async () => {
  await initPhysics();
  const attempts: [WorldId, number, number, number][] = [
    ['candy', 1, 2.1, 2.65],
    ['candy', 1, 1.5, 2.4],
    ['farm', 1, 3.3, 2.4],
    ['farm', 1, 2.1, 2.4],
    ['candy', 1, 2.6, 2.4],
    ['farm', 0, 2.6, 2.4],
    ['candy', 1, 9.1, 9.4],
  ];
  for (const [world, count, call, tap] of attempts) {
    const c = open(world, count);
    try {
      take(c, Math.min(call, tap), call < tap ? 'secondary' : 'primary');
      take(c, Math.max(call, tap), call < tap ? 'primary' : 'secondary');
      const { show } = c.snapshot();
      assert.equal(show?.calls, 1);
      assert.equal(show?.bounces, 1);
      assert.equal(show?.polka, null);
    } finally {
      c.dispose();
    }
  }
});

void test('even on a shared tick both thumb order and clearing the entrance matter', async () => {
  await initPhysics();
  const worlds: WorldId[] = ['farm', 'candy'];
  for (const world of worlds)
    for (const callFirst of [true, false]) {
      const c = open(world, 2);
      try {
        until(c, 2.4);
        c.action(callFirst ? 'secondary' : 'primary');
        c.action(callFirst ? 'primary' : 'secondary');
        const paired = callFirst === (world === 'candy');
        assert.equal(!!c.snapshot().show?.polka, paired);
        take(c, 3.21, 'secondary');
        assert.equal(c.snapshot().show?.calls, 1);
        take(c, 3.36, 'secondary');
        assert.equal(c.snapshot().show?.calls, paired ? 2 : 1);
        take(c, 3.61, 'secondary');
        assert.equal(c.snapshot().show?.calls, 2);
      } finally {
        c.dispose();
      }
    }
});

void test('consecutive Polkas build through the fourth bar, and leaving a gap starts a new line', async () => {
  await initPhysics();
  for (const skip of [false, true]) {
    const c = open('candy', 6);
    try {
      let chain = 0;
      for (const [index, at] of [2.4, 4.15, 5.9, 7.65, 9.4].entries()) {
        if (skip && index === 1) {
          chain = 0;
          continue;
        }
        const pass = c.snapshot().show?.waiting[0];
        if (!pass) assert.fail('Queue ran out');
        const lead = leads.some((world) => HOME_TEAM[world] === pass.friend);
        take(c, lead ? at - 0.27 : at, lead ? 'secondary' : 'primary');
        until(c, lead ? at : at + 0.2);
        const before = c.snapshot();
        c.action(lead ? 'primary' : 'secondary');
        const now = c.snapshot();
        if (index === 4) {
          assert.equal(now.show?.polka, before.show?.polka);
          continue;
        }
        chain++;
        assert.equal(now.show?.polka?.index, index);
        assert.equal(now.show?.polka?.chain, chain);
        assert.equal(now.havoc - before.havoc, (lead ? 100 : 0) + chain * 300);
      }
    } finally {
      c.dispose();
    }
  }
});

void test('replay retains the swing only after the second input, even with a retired rider', async () => {
  await initPhysics();
  const c = open('farm', 2);
  try {
    take(c, 2.4, 'primary');
    until(c, 2.56);
    const before = pose(c);
    take(c, 2.6, 'secondary');
    const hit = pose(c);
    const step = hit.wreck?.show?.polka;
    if (!step) assert.fail('Missing swing');
    c.step(STEP);
    const passenger = c.pieces.get(step.bodyId);
    if (!passenger) assert.fail('Missing rider');
    c.retire(passenger);
    until(c, 3.7);
    assert.equal(c.connectedBodies().has(step.bodyId), false);
    const frames = [before, hit, pose(c)];
    const end = replayFrame(frames, hit.time);
    const held = replayFrame(frames, hit.time - STEP);
    assert.equal(end.wreck?.show?.polka?.friend, 'eggatha');
    assert.equal(held.wreck?.show?.polka, null);
    assert.equal(held.wreck?.velocityX, before.wreck?.velocityX);
    assert.equal(held.wreck?.havoc, before.wreck?.havoc);
    assert.deepEqual(replayFrame(frames, hit.time).wreck?.show?.polka, step);
  } finally {
    c.dispose();
  }
});

void test('close untimed sends replace one spring even if the first rider retired', async () => {
  await initPhysics();
  for (const retire of [false, true]) {
    const { wreck: c } = drop({
      version: 10,
      world: 'office',
      ability: 'honk',
      catches: 3,
    });
    try {
      until(c, 2.3);
      c.action('primary');
      c.step(STEP);
      const first = c.snapshot().show?.polka;
      if (!first) assert.fail('Missing first partner');
      assert.ok(c.connectedBodies().has(first.bodyId));
      until(c, 2.65);
      if (retire) {
        const rider = c.pieces.get(first.bodyId);
        if (!rider) assert.fail('Lost first rider');
        c.retire(rider);
      }
      c.action('primary');
      const next = c.snapshot().show?.polka;
      if (!next) assert.fail('Missing replacement');
      assert.equal(next.chain, 2);
      assert.notEqual(next.bodyId, first.bodyId);
      assert.equal(c.connectedBodies().has(first.bodyId), false);
      c.step(STEP);
      const rig = c.connectedBodies();
      assert.equal(rig.has(first.bodyId), false);
      assert.ok(rig.has(next.bodyId));
      until(c, 3.5);
      assert.equal(c.connectedBodies().has(next.bodyId), false);
    } finally {
      c.dispose();
    }
  }
});
