import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignStep } from '../lib/game/campaign';
import { RELICS } from '../lib/game/content';
import * as runs from '../lib/game/run';

const minimalPool = ['spring', 'feather', 'wings', 'beans', 'loose'];
const catalogue = RELICS.map((r) => r.id);
const success = {
  distance: 800,
  style: 1500,
  havoc: 2200,
  bossHits: 9,
  badges: 3,
  skill: 2,
  disaster: 'Encore',
  failed: false,
};

function clearEvent(run: runs.RunState) {
  assert.equal(runs.beginAttempt(run), true);
  assert.equal(runs.settleAttempt(run, success, catalogue), true);
}

function offerAt(run: runs.RunState, index: number) {
  const offer = run.offers[index];
  if (!offer) assert.fail(`No offer in slot ${index} after stage ${run.stage}`);
  return offer;
}

for (const campaign of ['classic', 'grand'] as const) {
  void test(`a ${campaign} tour with all five shared relics equipped can finish every remaining event`, () => {
    const run = runs.newRun(
      'tour',
      100,
      false,
      undefined,
      'standard',
      campaign,
    );
    run.pool = [...minimalPool];
    const stages = campaignStep(run).events;
    for (let stage = 0; stage < stages; stage++) {
      clearEvent(run);
      if (stage === stages - 1) break;
      assert.equal(run.status, 'pitstop');
      if (stage < 4) {
        assert.ok(run.offers.every((id) => minimalPool.includes(id)));
        assert.equal(runs.nextStage(run), false);
        assert.equal(runs.takeRelic(run, offerAt(run, 0)), true);
      } else {
        assert.deepEqual(run.offers, []);
        assert.equal(
          run.rewardTaken,
          true,
          'the Continue button needs to be visible',
        );
        const before = structuredClone(run);
        assert.equal(runs.reroll(run, catalogue), false);
        assert.deepEqual(run, before);
      }
      assert.equal(runs.nextStage(run), true);
    }
    assert.equal(run.status, 'won');
    assert.equal(run.history.length, stages);
    assert.deepEqual(new Set(runs.items(run)), new Set(minimalPool));
  });
}

void test('a stale empty pit stop restores real choices or opens Continue without spending salvage', () => {
  const run = runs.newRun('tour', 100);
  run.pool = [...minimalPool];
  clearEvent(run);
  const draw = [...run.offers];
  const salvage = run.salvage;
  for (const stale of [[], ['spring'], ['honk'], ['feather', 'feather']]) {
    run.offers = stale;
    runs.restorePitStop(run);
    assert.deepEqual(run.offers, draw);
    assert.equal(run.rewardTaken, false);
    assert.equal(run.salvage, salvage);
    assert.equal(runs.nextStage(run), false);
  }

  run.passives = minimalPool.slice(1);
  run.offers = [];
  const legacy = structuredClone(run);
  runs.restorePitStop(run);
  assert.equal(run.rewardTaken, true);
  assert.equal(run.salvage, salvage);
  assert.equal(runs.nextStage(run), true);
  assert.equal(
    runs.nextStage(legacy),
    true,
    'direct consumers can also recover from an exhausted stop',
  );
});

void test('an already purchased reward stays purchased across pit stop recovery', () => {
  const run = runs.newRun('tour', 23);
  clearEvent(run);
  assert.equal(runs.takeRelic(run, offerAt(run, 0)), true);
  const saved = structuredClone(run);
  runs.restorePitStop(run);
  assert.deepEqual(run, saved);
  assert.equal(runs.takeRelic(run, offerAt(run, 1)), false);
  assert.equal(runs.nextStage(run), true);
  const briefing = structuredClone(run);
  runs.restorePitStop(run);
  assert.deepEqual(run, briefing);
});

void test('a stale offer cannot equip duplicate passives or spend a free pick on the same ability', () => {
  const run = runs.newRun('tour', 50);
  clearEvent(run);
  run.passives = ['beans'];
  run.offers = ['beans', 'spring', 'wings'];
  const before = structuredClone(run);
  assert.equal(runs.takeRelic(run, 'beans'), false);
  assert.equal(runs.takeRelic(run, 'spring'), false);
  assert.deepEqual(run, before);
  assert.equal(runs.takeRelic(run, 'wings'), true);
});

void test('the shop refuses to charge for reordering a fully visible relic pool', () => {
  const run = runs.newRun('tour', 41);
  run.pool = [...minimalPool];
  run.passives = ['feather'];
  clearEvent(run);
  assert.equal(run.offers.length, 3);
  const before = structuredClone(run);
  assert.equal(runs.reroll(run, catalogue), false);
  assert.deepEqual(run, before);
  assert.equal(runs.canReroll(run), false);
});

void test('every paid reroll changes at least one choice and repeats deterministically across devices', () => {
  for (let seed = 0; seed < 20; seed++) {
    const run = runs.newRun('tour', seed);
    run.pool = [...minimalPool];
    clearEvent(run);
    run.salvage = 500;
    const friend = structuredClone(run);
    friend.pool.reverse();
    for (let i = 0; i < 5; i++) {
      const previous = run.offers;
      const before = run.salvage;
      assert.equal(runs.reroll(run, []), true);
      assert.equal(runs.reroll(friend, catalogue), true);
      assert.deepEqual(friend.offers, run.offers);
      assert.ok(
        run.offers.some((id) => !previous.includes(id)),
        `unchanged seed ${seed}, draw ${i}`,
      );
      assert.equal(run.salvage, before - runs.price(run, 'reroll'));
      assert.equal(run.rerolls, i + 1);
      assert.equal(new Set(run.offers).size, 3);
      assert.ok(run.offers.every((id) => run.pool.includes(id)));
    }
    assert.equal(runs.canReroll(run), true);
    run.salvage = runs.price(run, 'reroll') - 1;
    assert.equal(runs.canReroll(run), false);
    assert.equal(runs.reroll(run, catalogue), false);
  }
});

void test('paid checkpoint recovery cannot introduce gear from outside a shared pool', () => {
  const run = runs.newRun('tour', 42);
  run.pool = [...minimalPool];
  clearEvent(run);
  const equipped = offerAt(run, 0);
  assert.equal(runs.takeRelic(run, equipped), true);
  run.offers = [equipped, 'honk'];
  runs.restorePitStop(run);
  assert.deepEqual(run.offers, [equipped]);
  assert.equal(runs.buyEquipment(run, 'honk'), false);
  assert.equal(runs.nextStage(run), true);
});

void test('a corrupt final pit stop cannot advance past the last playable stage', () => {
  const run = runs.newRun('tour', 42);
  run.stage = campaignStep(run).events - 1;
  run.status = 'pitstop';
  run.rewardTaken = true;
  const before = structuredClone(run);
  assert.equal(runs.nextStage(run), false);
  assert.deepEqual(run, before);
});

void test('paid replacement charges salvage once and only after the replacement is valid', () => {
  const run = runs.newRun('tour', 55);
  run.status = 'pitstop';
  run.rewardTaken = true;
  run.passives = ['beans', 'rubber', 'wings', 'magnet'];
  run.offers = ['feather'];
  run.salvage = 200;
  assert.equal(runs.buyEquipment(run, 'feather'), false);
  assert.equal(run.salvage, 200);
  assert.equal(runs.buyEquipment(run, 'feather', 'beans'), true);
  assert.equal(run.salvage, 200 - runs.price(run, 'equipment'));
  const paid = run.salvage;
  assert.equal(runs.buyEquipment(run, 'feather', 'rubber'), false);
  assert.equal(run.salvage, paid);
  assert.equal(run.rewardTaken, true);
});
