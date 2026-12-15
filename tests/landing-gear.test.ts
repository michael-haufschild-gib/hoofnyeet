import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { ringAt, RINGS } from '../lib/game/catalogue/encores/banking';
import type { Oddity } from '../lib/game/equipment/cues';
import { until } from './support/encore';
import { drop } from './support/landing';

const setups = [
  ['dentures', 'molar', 'hatch', 'pinata'],
  ['carbon', 'auditor', 'giblets', 'jury'],
  ['flush', 'lifering', 'coil', 'teapot'],
  ['disco', 'beater', 'trifle', 'rat'],
  ['frog', 'cupid', 'vows', 'bees'],
  ['cod', 'fridge', 'defib', 'valve'],
] as const;

function ride(w: CrashWorld, count: number, group: number) {
  for (let i = 0; i < count; i++) {
    until(w, Math.max(w.elapsed, ringAt(i) - RINGS.approach + 0.03));
    w.action('primary');
    assert.equal(w.snapshot().show?.perfect, i + 1);
    until(w, w.elapsed + 0.21);
    if ((i + 1) % group === 0) w.action('secondary');
  }
}

function cues(w: CrashWorld, item: Oddity) {
  return w.snapshot().gearCues?.filter((c) => c.item === item) ?? [];
}

void test('six new landing powers leave distinct replayable receipts and still go under the shoe', async () => {
  await initPhysics();
  for (const [ability, ...passives] of setups) {
    const { wreck } = drop({ ability, passives, version: 9, flips: 4 });
    try {
      const opening = wreck.snapshot();
      const live = cues(wreck, ability);
      assert.equal(live.length, 1, ability);
      assert.equal(opening.abilityReady, false);
      ride(wreck, 10, ability === 'disco' ? 1 : 3);
      const expected = {
        dentures: 3,
        carbon: 4,
        flush: 2,
        disco: 5,
        frog: 4,
        cod: 2,
      };
      assert.equal(cues(wreck, ability).length, expected[ability], ability);
      for (const item of passives)
        if (!['beater', 'bees', 'cupid'].includes(item))
          assert.ok(cues(wreck, item).length > 0, item);
      assert.deepEqual(
        opening.gearCues?.filter((c) => c.item === ability),
        live,
      );
      // Leave time for the soloist, piano, avalanche and final stomp.
      while (wreck.elapsed < 22 && !wreck.snapshot().settled) wreck.step(STEP);
      const end = wreck.snapshot();
      assert.equal(end.settled, true, ability);
      assert.ok(
        end.time > 16 && end.time < 22,
        ability + ' curtain ' + end.time,
      );
      assert.ok(end.show?.stomp?.strike, ability);
      assert.ok(Number.isFinite(end.focusX));
      assert.ok(end.bodies.length <= 80);
    } finally {
      wreck.dispose();
    }
  }
});

void test('a charge gets one perk payment even through duplicate actions', async () => {
  await initPhysics();
  for (const [ability, ...passives] of setups) {
    const { wreck } = drop({
      ability,
      passives,
      version: 9,
      flips: 5,
      catches: 2,
    });
    try {
      ride(wreck, 6, ability === 'cod' ? 3 : 1);
      const previous = wreck.snapshot();
      const total = (item: Oddity) =>
        cues(wreck, item).reduce((sum, c) => sum + c.points, 0);
      for (let i = 0; i < 10; i++) wreck.action('secondary');
      assert.equal(previous.gearCues, wreck.snapshot().gearCues);
      if (ability === 'dentures') assert.equal(total('molar'), 2100);
      if (ability === 'carbon') {
        assert.equal(total('auditor'), 2400);
        assert.equal(total('jury'), 1200);
        assert.equal(total('giblets'), 1800);
      }
      if (ability === 'disco') {
        assert.equal(total('rat'), 2100);
        assert.equal(total('disco'), 2400);
      }
      if (ability === 'frog') assert.equal(total('vows'), 2400);
      if (ability === 'cod') assert.equal(total('valve'), 3000);
    } finally {
      wreck.dispose();
    }
  }
});

void test('wind-up teeth and loose cargo reach live Rapier bodies on the matching beat', async () => {
  await initPhysics();
  const { wreck } = drop({
    ability: 'carbon',
    passives: ['hatch', 'tram', 'teapot', 'fridge'],
    version: 9,
  });
  try {
    const count = (part: string) =>
      wreck.snapshot().bodies.filter((b) => b.part === part).length;
    assert.ok(count('surprisedHead') >= 2);
    wreck.action('primary');
    assert.ok(count('panicEgg') >= 4);
    until(wreck, 3.2);
    assert.equal(count('gear/cod'), 3);
    until(wreck, 8.7);
    assert.equal(cues(wreck, 'tram').length, 2);
    assert.ok(count('gear/tram') >= 1);
  } finally {
    wreck.dispose();
  }
});

void test('the cod likes single jabs, the paddles reward saving, lunges never change the banked score', async () => {
  await initPhysics();
  function launch(passives: string[], span: number) {
    const { wreck } = drop({ ability: 'cod', passives, version: 9 });
    try {
      ride(wreck, span, span);
      const frame = wreck.snapshot();
      if (frame.velocityX === undefined) assert.fail('missing boost speed');
      return [frame.velocityX, frame.show?.bank?.paid] as const;
    } finally {
      wreck.dispose();
    }
  }
  const single = launch([], 1),
    triple = launch([], 3);
  const wake = launch(['fridge'], 1),
    volts = launch(['defib'], 3);
  const pump = launch(['defib', 'valve'], 3);
  assert.ok(wake[0] > single[0]);
  assert.ok(volts[0] > triple[0] && pump[0] > volts[0]);
  assert.equal(single[1], wake[1]);
  assert.equal(triple[1], volts[1]);
  assert.equal(triple[1], pump[1]);
});
