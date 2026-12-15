import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { modifiers, relicById, synergies } from '../lib/game/content';
import { SCALE } from '../lib/game/crash/stage';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { ringAt } from '../lib/game/catalogue/encores/banking';
import { createGame, STEP } from '../lib/game/simulation';
import { until, untilGold } from './support/encore';

// Free the head from incidental scenery. The measured distance still comes
// directly from solver positions in the active crash, including paid bursts.
function scene(equipment: string[], contentVersion = 8) {
  const state = createGame();
  Object.assign(state, {
    contentVersion,
    phase: 'landing',
    launched: true,
    reactive: true,
    crew: boardingOrder('farm', 613),
    equipment,
    mod: modifiers(equipment),
    vx: 430,
    vy: 310,
    impactX: 3470,
    seed: 613,
    landing: 'mud',
  });
  const crash = new CrashWorld(state);
  crash.disassemble();
  for (const [i, p] of [...crash.pieces.values()].entries()) {
    p.body.setTranslation({ x: -130 - 4 * i, y: -50 }, true);
    p.body.setLinvel({ x: 0, y: 0 }, true);
  }
  crash.focus.setTranslation({ x: 140, y: -120 }, true);
  return crash;
}
function bounce(crash: CrashWorld, index: number, gold = false) {
  if (gold) untilGold(crash, index);
  else until(crash, ringAt(index) - 0.18);
  crash.focus.setLinvel({ x: 0, y: 0 }, true);
  crash.action('primary');
  const before = crash.snapshot();
  until(crash, crash.elapsed + 0.22);
  const travel = crash.snapshot().focusX - before.focusX;
  return { travel, velocity: before.velocityX ?? 0, bank: before.show?.bank };
}

void test('Ghost Insurance pushes a real first bounce farther once, including after a delayed start', async () => {
  await initPhysics();
  for (const rescue of [false, true]) {
    const regular = scene([]),
      haunted = scene(['ghostly']);
    try {
      if (rescue) {
        until(regular, 2.16);
        until(haunted, 2.16);
      }
      const index = 0;
      const original = bounce(regular, index),
        gift = bounce(haunted, index);
      assert.ok(gift.velocity > original.velocity + 200);
      assert.ok(gift.travel > original.travel + 100);
      assert.deepEqual(gift.bank, original.bank);
      assert.equal(haunted.snapshot().kicks, 0);
      for (const turn of [index + 1, index + 2]) {
        const ordinary = bounce(regular, turn, true);
        const next = bounce(haunted, turn, true);
        assert.equal(next.velocity, ordinary.velocity);
        assert.equal(next.bank?.last?.grade, 'perfect');
        assert.deepEqual(next.bank, ordinary.bank);
      }
    } finally {
      regular.dispose();
      haunted.dispose();
    }
  }
});

function encore(crash: CrashWorld, x: number) {
  const leg = crash.spawn('straightLeg', x, -950, 40, 80, true);
  const piano = crash.spawn('piano', x + 95, -950, 88, 92);
  piano.body.setLinvel({ x: -20, y: 0 }, true);
  for (let i = 0; i < 12; i++) crash.step(STEP);
  const cue = crash
    .snapshot()
    .combinations?.find((c) => c.kind === 'haunted-encore');
  assert.equal(cue?.targetId, leg.body.handle);
  return cue;
}

void test('the piano encore gives an extra shove on contact and keeps the old kick refund on v7', async () => {
  await initPhysics();
  for (const revision of [7, 8]) {
    const crash = scene(['piano', 'ghostly'], revision);
    try {
      until(crash, 0.55);
      if (revision === 7) {
        assert.equal(crash.snapshot().kicks, 4);
        crash.action('primary');
        assert.equal(crash.snapshot().kicks, 3);
      }
      crash.focus.setLinvel({ x: 0, y: 0 }, true);
      const cue = encore(crash, 5000);
      const hit = crash.snapshot();
      assert.equal(hit.kicks, revision === 7 ? 4 : 0);
      if (revision === 8) {
        assert.ok(crash.focus.linvel().x > 32);
        assert.equal(hit.show?.bank?.turn, 0);
        assert.equal(hit.show?.bank?.pot, 0);
      } else {
        assert.equal(hit.show?.bank, undefined);
        assert.ok(crash.focus.linvel().x <= 32);
      }
      assert.equal(crash.drain().filter((e) => e.id === cue?.id).length, 1);
    } finally {
      crash.dispose();
    }
  }
});

void test('a free ghost burst or piano contact cannot replace a faster paid BOOST or spend it twice', async () => {
  await initPhysics();
  const crash = scene(['ghostly', 'piano']);
  try {
    const gift = bounce(crash, 0);
    crash.action('secondary');
    const paid = crash.snapshot();
    const speed = crash.focus.linvel().x;
    assert.ok(SCALE * speed > gift.velocity);
    assert.equal(paid.show?.bank?.paid, gift.bank?.pot);
    encore(crash, 5000);
    assert.ok(crash.focus.linvel().x >= speed - 1e-4);
    crash.propel(9, 8, 20);
    assert.ok(crash.focus.linvel().x >= speed - 1e-4);
    crash.action('secondary');
    const current = crash.snapshot();
    assert.equal(current.show?.bank?.boosts?.length, 1);
    assert.equal(current.show?.bank?.paid, paid.show?.bank?.paid);
  } finally {
    crash.dispose();
  }
});

void test('ground gear explains current boosts and never prompts the old ability button', () => {
  const ghost = relicById('ghostly');
  assert.match(ghost.description, /first bounce/i);
  assert.doesNotMatch(relicById('pinball').description, /kick/i);
  assert.doesNotMatch(relicById('dynamite').description, /right control/i);
  const pair = synergies(['ghostly', 'piano'])[0];
  assert.match(pair?.effect ?? '', /push|burst/i);
});
