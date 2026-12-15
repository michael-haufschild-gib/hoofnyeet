import test from 'node:test';
import assert from 'node:assert/strict';
import { type Ability, RELICS } from '../lib/game/catalogue/relics';
import { controlPair } from '../app/arcade/pads';
import { initPhysics } from '../lib/game/crash';
import { STEP, PHYSICS, act } from '../lib/game/simulation';
import { MOVES } from '../lib/game/equipment/second';
import {
  GOLD_QUALITY,
  launchPower,
} from '../lib/game/catalogue/encores/runway';
import { drop } from './support/landing';
import { until } from './support/encore';

function run(ability: Ability, quality: number, active: boolean) {
  const { wreck } = drop({
    version: 9,
    speed: 310,
    quality,
    ability,
    seed: 5880,
  });
  const start = wreck.snapshot();
  let last = start.focusX;
  let stationary = 0,
    longest = 0;
  try {
    for (let i = 0; i < 22 / STEP; i++) {
      if (active && i % 19 === 0) wreck.action('primary');
      if (active && i % 24 === 5) wreck.action('secondary');
      wreck.step(STEP);
      if (i % 12 !== 11) continue;
      const frame = wreck.snapshot();
      const open = frame.show?.bank?.state === 'live';
      // A collision may stop the forward motion for its punchline. A
      // pile must not keep the runner still throughout another charge.
      stationary = open && frame.focusX - last < 13 ? stationary + 1 : 0;
      longest = Math.max(stationary, longest);
      last = frame.focusX;
      if (!frame.settled) continue;
      assert.ok(frame.show?.stomp?.strike);
      assert.ok(frame.time > 13);
      assert.ok(longest < 10, ability + ' stationary for ' + longest / 10);
      if (active) assert.equal(frame.show?.perfect, 10);
      return frame.focusX - start.focusX;
    }
    return assert.fail('Shoe failed to land');
  } finally {
    wreck.dispose();
  }
}

void test('strike grade carries through a whole run with or without input, right up to the shoe', async () => {
  await initPhysics();
  for (const active of [false, true]) {
    let gold = 0,
      skim = 0;
    for (const ability of ['spring', 'dynamite', 'cod'] as const) {
      gold += run(ability, 0.94, active);
      skim += run(ability, 0.19, active);
    }
    assert.ok(gold > skim * 1.35, 'gold ' + gold + ', skim ' + skim);
  }
});

void test('board gold accepts every tick of a held gallop without separating early and late hits', () => {
  for (let tick = 0; tick < 18; tick++) {
    const speed = PHYSICS.maxSpeed - tick * STEP * PHYSICS.decay;
    assert.equal(launchPower({ speed, quality: GOLD_QUALITY }), 1);
    assert.ok(launchPower({ speed, quality: 0.4 }) < 0.5);
    assert.ok(launchPower({ speed: PHYSICS.minSpeed, quality: 1 }) < 1);
  }
});

void test('each new signature has a distinct air trick and a real landing action on the same secondary button', async () => {
  await initPhysics();
  const airborne = new Set<string>();
  const grounded = new Set<string>();
  const paths = new Set<string>();
  for (const { ability } of RELICS) {
    if (!ability) continue;
    const { state, wreck } = drop({
      version: 9,
      ability,
      speed: 310,
      quality: 1,
    });
    try {
      const flight = { ...state, y: -193, vy: 121, vx: 657 };
      flight.phase = 'flight';
      const trick = controlPair(flight, false).secondary;
      assert.equal(trick.label, MOVES[ability].air);
      airborne.add(trick.label);
      act(flight, 'secondary');
      paths.add(flight.vx + '-' + flight.vy);
      assert.equal(flight.flipActive, true);
      until(wreck, 1.45);
      wreck.action('primary');
      until(wreck, 1.67);
      state.wreck = wreck.snapshot();
      const fire = controlPair(state, false).secondary;
      assert.equal(fire.disabled, false);
      grounded.add(fire.label);
      assert.equal(fire.label, MOVES[ability].ground);
      const prior = state.wreck;
      const previous = JSON.stringify(prior);
      wreck.action('secondary');
      wreck.action('secondary');
      const spent = wreck.snapshot();
      assert.equal(spent.show?.bank?.boosts?.length, 1);
      assert.ok(
        spent.bodies.some(
          (body) => !prior.bodies.some((p) => p.id === body.id),
        ),
        ability,
      );
      until(wreck, 2.4);
      assert.equal(JSON.stringify(prior), previous);
      assert.ok(Number.isFinite(wreck.snapshot().focusX));
    } finally {
      wreck.dispose();
    }
  }
  assert.equal(airborne.size, 12);
  assert.equal(grounded.size, 12);
  assert.ok(paths.size >= 10);
});
