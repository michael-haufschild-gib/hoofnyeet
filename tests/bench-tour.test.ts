import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { Pilot } from '../scripts/bench/pilots.js';
import { playTour } from '../scripts/bench/tour.js';
import { driveRound } from '../scripts/round-driver.mjs';

void test('a lit jump prompt takes a reaction and cannot silently trigger a second jump', () => {
  const pilot = new Pilot('cue', 127);
  const pads = { secondary: { hot: false } };
  assert.equal(pilot.decide(0, 'runup', pads), undefined);
  assert.equal(pilot.decide(400, 'runup', pads), 'primary');
  assert.equal(pilot.decide(2000, 'runup', pads), undefined);
  pads.secondary.hot = true;
  assert.equal(pilot.decide(2200, 'runup', pads), undefined);
  assert.equal(pilot.decide(2300, 'runup', pads), undefined);
  assert.equal(pilot.decide(2800, 'runup', pads), 'secondary');
  assert.equal(pilot.decide(3400, 'runup', pads), undefined);
  assert.equal(pilot.report.jumpMs, 600);
});

void test('a casual tapper and a button masher keep playing through the vault', () => {
  const pair = { primary: { label: 'BUCK' }, secondary: { label: 'BITE' } };
  for (const hand of ['mash', 'casual']) {
    const pilot = new Pilot(hand, 127);
    const actions = [];
    for (let step = 0; step < 1200; step += 30) {
      const input = pilot.decide(
        step,
        step < 825 ? 'approach' : 'compression',
        pair,
      );
      if (input) actions.push(input);
    }
    assert.ok(actions.length >= 2, hand);
    assert.ok(actions.every((x) => x === 'primary' || x === 'secondary'));
  }
});

void test('only archived v10 forgives jumping after the current and v9 post deadlines', async () => {
  await initPhysics();
  // Each of these three different input streams includes a late reaction.
  const course = {
    mode: 'classic',
    player: 'mash',
    hz: 15,
    seed: 15694,
    date: '2026-12-18',
  };
  const now = await playTour({ ...course, version: 10 });
  assert.equal(now.won, true);
  assert.equal(now.clears, 9);
  assert.equal(now.rows[0].distracted, true);
  for (const row of now.rows) assert.ok(!row.blockers.includes('jump-post'));
  for (const version of [9, 11]) {
    const result = await playTour({ ...course, version });
    assert.equal(result.status, 'lost');
    assert.equal(result.score, 0);
    assert.equal(result.attempts, 3);
    for (const [index, attempt] of result.rows.entries()) {
      assert.equal(attempt.event, 1);
      assert.equal(attempt.retry, index);
      assert.equal(attempt.insurance, 2 - index);
      assert.equal(attempt.distracted, true);
      assert.deepEqual(attempt.blockers, ['jump-post']);
      assert.equal(attempt.crew, 0);
    }
  }
});

void test('irregular touch input at thirty hertz produces a repeatable playable Quick incident', async () => {
  await initPhysics();
  const options = {
    mode: 'quick',
    player: 'casual',
    hz: 30,
    seed: 127,
    date: '2026-12-18',
  };
  const run = await playTour(options);
  const [attempt] = run.rows;
  assert.equal(run.won, true);
  assert.equal(run.attempts, 1);
  assert.ok(attempt.taps > 1 && attempt.jumpMs >= 150);
  assert.ok(attempt.flips > 0 && attempt.bounces > 0);
  assert.ok(attempt.replay.frames > 10 && attempt.replay.highlights > 0);
  assert.ok(attempt.phases.flight > 0 && attempt.phases.landing > 0);
  assert.deepEqual(await playTour(options), run);
});

void test('the production driver presses fixed sides for Run, Jump, air tricks and ground powers', async () => {
  const stages = [
    ['RUN', 'JUMP', false, false],
    ['RUN', 'JUMP', false, true],
    ['RUN', 'JUMP', false, true],
    ['FLAP', 'COIL', true, false],
    ['FART BOOST', 'COIL', false, true],
    ['BOUNCE', 'FART', true, false],
    ['PUNCH', 'POGO', false, true],
    ['BOUNCE', 'FART', true, false],
    ['PUNCH', 'POGO', false, true],
  ] as const;
  let i = 0;
  const page = {
    evaluate() {
      const pair = stages[i++];
      if (!pair) return { done: true };
      const [first, second, bounce, ready] = pair;
      return {
        primary: { label: first, enabled: true, hot: bounce },
        secondary: { label: second, enabled: true, hot: ready },
        now: i * 520,
      };
    },
    waitForTimeout() {},
  };
  const buttons: boolean[] = [];
  const { actions, presses } = await driveRound(page, (left: boolean) =>
    buttons.push(left),
  );
  assert.deepEqual(actions, {
    run: 1,
    jump: 1,
    flap: 1,
    trick: 1,
    bounce: 2,
    power: 2,
  });
  assert.deepEqual(presses, {
    RUN: 1,
    JUMP: 1,
    FLAP: 1,
    COIL: 1,
    BOUNCE: 2,
    POGO: 2,
  });
  assert.deepEqual(buttons, [
    false,
    true,
    true,
    false,
    true,
    false,
    true,
    false,
  ]);
});
