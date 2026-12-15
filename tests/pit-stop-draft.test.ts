import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignStep } from '../lib/game/campaign';
import { RELICS, synergies } from '../lib/game/content';
import * as runs from '../lib/game/run';
import { defaultSave, readSave } from '../lib/game/storage';

function pitStop(seed: number, rules: runs.RunState['rules'] = 'standard') {
  const run = runs.newRun('tour', seed, false, undefined, rules);
  run.status = 'pitstop';
  run.salvage = 500;
  return run;
}

const clear = {
  failed: false,
  distance: 900,
  style: 2200,
  havoc: 4500,
  bossHits: 5,
  badges: 3,
  disaster: 'Encore',
};

function makesCombo(run: runs.RunState, hand: string[]) {
  return synergies([...runs.items(run), ...hand]).some(
    (pair) =>
      !(run.rules === 'one-flap' && pair.id === 'organ-applause') &&
      pair.items.some((card) => hand.includes(card)),
  );
}

void test('each opening teaches a real pair without serving beans every time', () => {
  const active = RELICS.filter((r) => r.category === 'active').map((r) => r.id);
  const wild = new Set<string>();
  let beans = 0;
  for (let seed = 1; seed <= 128; seed++) {
    const run = pitStop(seed);
    run.offers = runs.offers(run, []);
    const first = run.offers[0];
    if (!first) assert.fail('Every full pool should offer a wild card');
    wild.add(first);
    assert.equal(new Set(run.offers).size, 3);
    assert.equal(makesCombo(run, run.offers), true, `seed ${seed}`);
    assert.equal(
      run.offers.every((card) => active.includes(card)),
      false,
    );
    if (run.offers.includes('beans')) beans++;
    else {
      assert.equal(runs.reroll(run, []), true);
      assert.equal(run.offers.includes('beans'), true);
    }
  }
  assert.ok(beans >= 32 && beans <= 96, `instant combustion in ${beans}/128`);
  assert.ok(wild.size >= 24, `only ${wild.size} different leading cards`);
});

void test('spending salvage reveals the whole eligible pool before any repeats', () => {
  for (let size = 5; size <= RELICS.length; size++) {
    const run = pitStop(size);
    const stock = run.pool
      .filter((card) => card !== run.ability)
      .slice(0, size - 1);
    run.pool = [...stock, run.ability];
    run.offers = runs.offers(run, []);
    const seen = new Set(run.offers);
    const friend = structuredClone(run);
    friend.pool.reverse();
    for (let tick = 1; tick <= Math.ceil(size / 3); tick++) {
      const before = run.offers;
      assert.equal(runs.reroll(run, []), true);
      assert.equal(runs.reroll(friend, ['ghost']), true);
      assert.deepEqual(run.offers, friend.offers);
      assert.deepEqual(run.offers, runs.offers(run, []));
      assert.equal(new Set(run.offers).size, 3);
      const fresh = run.offers.filter((card) => !before.includes(card));
      assert.equal(fresh.length, Math.min(stock.length - 3, 3));
      for (const card of run.offers) seen.add(card);
      assert.equal(seen.size, Math.min(stock.length, (tick + 1) * 3));
    }
    assert.deepEqual(seen, new Set(stock));
  }
});

void test('a migrated hand matching the next page still buys fresh cards', () => {
  const run = pitStop(179);
  run.offers = runs.offers({ ...run, rerolls: 1 }, []).reverse();
  const previous = [...run.offers];
  runs.restorePitStop(run);
  assert.deepEqual(run.offers, previous);
  assert.equal(runs.reroll(run, []), true);
  assert.equal(
    run.offers.some((card) => previous.includes(card)),
    false,
  );
  assert.equal(run.rerolls, 1);
  assert.equal(run.salvage, 475);
});

void test('paid pages still teach pairs while the unseen cards can make one', () => {
  for (let seed = 1; seed <= 64; seed++) {
    const run = pitStop(seed);
    run.passives = ['eyes', 'confetti', 'heavy'];
    run.offers = runs.offers(run, []);
    const unseen = new Set(
      run.pool.filter((card) => !runs.items(run).includes(card)),
    );
    const pages = Math.ceil(unseen.size / 3);
    for (let page = 0; page < pages; page++) {
      const fresh = run.offers.filter((card) => unseen.has(card));
      if (makesCombo(run, [...unseen])) {
        assert.equal(
          makesCombo(run, fresh),
          true,
          `seed ${seed}, page ${page}`,
        );
      }
      for (const card of fresh) unseen.delete(card);
      if (!unseen.size) break;
      assert.equal(runs.reroll(run, []), true);
    }
    assert.equal(unseen.size, 0);
  }
});

void test('the reroll hint counts useful cards and warns when the deck repeats', () => {
  const run = pitStop(72, 'one-flap');
  run.pool = [
    'spring',
    'wings',
    'salvage',
    'lucky',
    'beans',
    'eyes',
    'rubber',
    'rocket',
    'ghost',
    'helmet',
    'honk',
  ];
  run.stage = 7;
  run.luckyUsed = true;
  run.offers = runs.offers(run, []);
  assert.equal(runs.rerollHint(run), '4 cards left');
  assert.equal(runs.reroll(run, []), true);
  assert.equal(runs.rerollHint(run), '1 card left');
  assert.equal(runs.reroll(run, []), true);
  assert.equal(runs.rerollHint(run), 'Deck repeats');
  const [card] = run.offers;
  if (!card) assert.fail('Expected a final purchase after cycling this deck');
  assert.equal(runs.takeRelic(run, card), true);
  assert.equal(runs.rerollHint(run), '');
});

void test('one-winged stops suppress spent luck and unusable extra flaps', () => {
  const run = pitStop(19, 'one-flap');
  run.pool = ['spring', 'wings', 'feather', 'lucky', 'helmet'];
  run.luckyUsed = true;
  run.offers = ['lucky', 'wings', 'helmet'];
  runs.restorePitStop(run);
  assert.deepEqual(new Set(run.offers), new Set(['helmet', 'feather']));
  assert.equal(runs.canReroll(run), false);
  run.passives.push('feather');
  assert.deepEqual(new Set(runs.offers(run, [])), new Set(['wings', 'helmet']));
  run.luckyUsed = false;
  assert.equal(runs.offers(run, []).includes('lucky'), true);
});

for (const campaign of ['classic', 'grand'] as const) {
  void test(`the last ${campaign} stop cannot strand players with only dead economic cards`, () => {
    const run = pitStop(57, 'one-flap');
    run.campaign = campaign;
    run.pool = ['spring', 'salvage', 'discount', 'wings', 'lucky'];
    run.luckyUsed = true;
    run.stage = campaignStep(run).events - 3;
    assert.deepEqual(
      new Set(runs.offers(run, [])),
      new Set(['discount', 'salvage']),
    );
    run.stage++;
    run.offers = ['discount', 'salvage', 'lucky'];
    runs.restorePitStop(run);
    assert.deepEqual(run.offers, []);
    assert.equal(run.rewardTaken, true);
    assert.equal(runs.nextStage(run), true);
  });
}

void test('full builds can decline once without payout and still buy equipment', () => {
  const run = pitStop(45);
  run.offers = ['feather', 'honk', 'piano'];
  run.passives = ['beans', 'tailwind', 'magnet'];
  assert.equal(runs.canKeepLoadout(run), false);
  assert.equal(runs.keepLoadout(run), false);
  run.passives.push('eyes');
  assert.equal(runs.nextStage(run), false);
  const before = structuredClone(run);
  assert.equal(runs.canKeepLoadout(run), true);
  assert.equal(runs.keepLoadout(run), true);
  assert.deepEqual(run, { ...before, rewardTaken: true });
  assert.equal(runs.keepLoadout(run), false);
  assert.equal(runs.reroll(run, []), false);
  assert.equal(runs.takeRelic(run, 'honk'), false);
  assert.equal(runs.buyEquipment(run, 'honk'), true);
  assert.equal(run.salvage, 410);
  assert.equal(run.ability, 'honk');
  assert.equal(runs.nextStage(run), true);
  run.rewardTaken = false;
  assert.equal(runs.keepLoadout(run), false);
});

void test('paid redraws resume from a real checkpoint and reset next stage', () => {
  const run = runs.newRun('tour', 215);
  const saved = defaultSave();
  run.pool = [...saved.unlocked];
  assert.equal(runs.beginAttempt(run), true);
  assert.equal(runs.settleAttempt(run, clear, []), true);
  assert.equal(runs.reroll(run, []), true);
  const raw = JSON.stringify({ ...saved, run });
  const copy = readSave({ getItem: () => raw }).run;
  if (!copy) assert.fail('A complete v2 pit stop must resume');
  assert.equal(copy.rerolls, 1);
  assert.deepEqual(copy.offers, run.offers);
  assert.equal(runs.reroll(run, []), true);
  assert.equal(runs.reroll(copy, []), true);
  assert.deepEqual(copy.offers, run.offers);
  const [pick] = copy.offers;
  if (!pick) assert.fail('Cannot continue without a pick');
  assert.equal(runs.takeRelic(copy, pick), true);
  assert.equal(runs.nextStage(copy), true);
  assert.equal(copy.rerolls, 0);
});

void test('old lifetime redraw counts cannot skip a new stop’s opening deal', () => {
  const legacy = runs.newRun('tour', 87);
  legacy.contentVersion = 6;
  legacy.rerolls = 8;
  assert.equal(runs.beginAttempt(legacy), true);
  const raw = JSON.stringify({ ...defaultSave(), run: legacy });
  const restored = readSave({ getItem: () => raw }).run;
  if (!restored) assert.fail('A valid old tour should migrate');
  assert.equal(restored.status, 'briefing');
  assert.equal(runs.beginAttempt(restored), true);
  assert.equal(runs.settleAttempt(restored, clear, []), true);
  assert.equal(restored.rerolls, 0);
  assert.deepEqual(restored.offers, runs.offers(runs.newRun('tour', 87), []));
});

void test('resuming a paid stop removes expired gear without refunding the free pick', () => {
  const run = pitStop(33, 'one-flap');
  run.rewardTaken = true;
  run.luckyUsed = true;
  run.passives = ['rocket'];
  run.offers = ['rocket', 'lucky', 'wings'];
  runs.restorePitStop(run);
  assert.deepEqual(run.offers, ['rocket']);
  assert.equal(runs.buyEquipment(run, 'wings'), false);
  assert.equal(run.salvage, 500);
  assert.equal(runs.nextStage(run), true);
});
