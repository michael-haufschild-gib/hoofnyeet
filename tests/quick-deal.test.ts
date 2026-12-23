import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELICS,
  WORLDS,
  random,
  relicById,
  synergies,
} from '../lib/game/content';
import { QuickDeck } from '../lib/game/catalogue/quick-play';
import { restartChallenge } from '../lib/game/session/checkpoints';
import {
  newRun,
  challengeUrl,
  runFromChallenge,
  sameChallenge,
  items,
} from '../lib/game/run';

function checkDeal(hand: ReturnType<QuickDeck['draw']>) {
  assert.equal(hand.passives.length, 3);
  assert.equal(new Set(hand.passives).size, 3);
  const selected = hand.passives.map(relicById);
  assert.equal(
    selected.every((r) => r.category !== 'active'),
    true,
  );
  assert.equal(
    selected.some((r) => r.category === 'flight'),
    true,
  );
  assert.equal(
    selected.some((r) => r.category !== 'flight'),
    true,
  );
  assert.equal(
    selected.some((r) => ['lucky', 'discount', 'salvage'].includes(r.id)),
    false,
  );
  assert.equal(relicById(hand.ability).category, 'active');
  assert.ok(synergies([...hand.passives, hand.ability]).length > 0);
}

void test('Quick deals all twenty-four worlds and twelve powers on independent rotations with real combos and fresh perks', () => {
  const active = new Set(RELICS.filter((r) => r.ability).map((r) => r.id));
  const bag = new QuickDeck();
  const stream = random(37);
  const offered = new Set<string>();
  const deals = new Set<string>();
  const bonuses = new Set<string>();
  let previous: ReturnType<QuickDeck['draw']> | undefined;
  const powers = new Set<string>();
  const roster = new Set(WORLDS.map((w) => w.id));
  for (let trip = 0; trip < 240; trip++) {
    const worlds = new Set<string>();
    for (let round = 0; round < WORLDS.length; round++) {
      const seed = Math.floor(stream() * 0x100000000);
      const hand = bag.draw(seed);
      checkDeal(hand);
      assert.deepEqual(bag.draw(seed), hand);
      assert.notEqual(hand.world, previous?.world);
      assert.notEqual(hand.ability, previous?.ability);
      assert.equal(
        hand.passives.some((p) => previous?.passives.includes(p)),
        false,
      );
      worlds.add(hand.world);
      assert.ok(!powers.has(hand.ability), hand.ability);
      powers.add(hand.ability);
      if (powers.size === active.size) {
        assert.deepEqual(powers, active);
        powers.clear();
      }
      for (const p of hand.passives) offered.add(p);
      for (const bonus of synergies([...hand.passives, hand.ability]))
        bonuses.add(bonus.id);
      deals.add(hand.ability + ' ' + hand.passives.slice().sort().join(' '));
      bag.played(hand);
      bag.played(hand);
      previous = hand;
    }
    assert.deepEqual(worlds, roster);
  }
  assert.equal(powers.size, 0);
  assert.equal(bonuses.size, 24);
  assert.ok(deals.size >= 350, 'only ' + deals.size + ' unique surprise kits');
  assert.equal(offered.size, 45);
});

void test('a manual choice counts as the last destination even without any extras', () => {
  for (const world of WORLDS) {
    const deck = new QuickDeck();
    deck.played({ ...newRun('quick'), world: world.id });
    for (const seed of [0, 1, 3, 123456, 0xffffffff]) {
      const deal = deck.draw(seed);
      assert.notEqual(deal.world, world.id);
      assert.notEqual(deal.ability, 'spring');
      checkDeal(deal);
    }
  }
});

void test('Quick rematch and shared challenges keep the exact draw without retaining the score', () => {
  const bag = new QuickDeck();
  for (let seed = 0; seed < 32; seed++) {
    const run = Object.assign(
      newRun('quick', seed, !!(seed % 2)),
      bag.draw(seed),
    );
    run.score = 69312;
    run.attempt = 1;
    run.status = 'won';
    const url = new URL(challengeUrl(run, 'https://example.org/?deal=old'));
    assert.equal(url.searchParams.getAll('deal').length, 1);
    const invited = runFromChallenge(url.search);
    if (!invited) assert.fail('Rejected ' + url);
    assert.equal(invited.target, run.score);
    const next = restartChallenge(run);
    const rematch = restartChallenge(invited);
    for (const copy of [invited, next, rematch]) {
      assert.deepEqual(items(copy), items(run));
      assert.notEqual(copy.passives, run.passives);
      assert.equal(copy.seed, run.seed);
      assert.equal(copy.assisted, run.assisted);
      assert.equal(copy.world, run.world);
      assert.equal(copy.score, 0);
      assert.equal(copy.status, 'briefing');
    }
    assert.equal(sameChallenge(invited, rematch), true);
    assert.equal(
      sameChallenge(invited, { ...rematch, ability: 'unavailable' }),
      false,
    );
    assert.equal(sameChallenge(invited, { ...rematch, passives: [] }), false);
    assert.equal(next.target, undefined);
    bag.played(run);
  }
});

void test('only a Quick link with a well-formed standalone deal can borrow gear', () => {
  const base = (mode: 'daily' | 'tour' | 'quick') =>
    new URL(challengeUrl(newRun(mode, 55), 'https://example.org/'));
  for (const mode of ['daily', 'tour', 'quick'] as const) {
    const url = base(mode);
    assert.equal(url.searchParams.has('deal'), false);
    const plain = runFromChallenge(url.search);
    if (!plain) assert.fail(mode);
    assert.deepEqual(items(plain), ['spring']);
    const extras = ['0.5.12.28'];
    url.searchParams.append('deal', extras[0] ?? '');
    assert.equal(!!runFromChallenge(url.search), mode === 'quick');
    url.searchParams.append('deal', '0.5.12.28');
    assert.equal(runFromChallenge(url.search), null);
  }
  for (const bad of [
    '',
    '99',
    '-1.0.5.29',
    '0.1.1.29',
    '7.01.0.29',
    '0.5.13.0',
    '0.5.13.999',
    '0.5.13.29.2',
    '0.5..28',
    '0.5.14.28',
    '0.5.28.29',
  ]) {
    const url = base('quick');
    url.searchParams.set('deal', bad);
    assert.equal(runFromChallenge(url.search), null, bad);
  }
});

import { waitingCourse } from './support/waiting-course';

void test('Surprise goes straight to the course, Again repeats it and a new spin discards the kit without changing a Tour or Daily', async (t) => {
  const { game, gate } = waitingCourse(t);
  const saved = newRun('tour', 433);
  const daily = newRun('daily', 36);
  game.save.run = saved;
  game.save.parked = daily;
  const unlocked = [...game.save.unlocked];
  game.save.rounds = 1;
  const play = game.surprise();
  const initial = game.run;
  if (!initial) assert.fail('No surprise');
  checkDeal(initial);
  assert.equal(initial.attempt, 0);
  await game.surprise();
  assert.equal(game.run, initial);
  gate.resolve();
  await play;
  assert.equal(game.screen, 'game');
  assert.equal(game.state.phaseTime, 0);
  assert.equal(initial.attempt, 1);
  assert.deepEqual(game.state.equipment, items(initial));
  assert.equal(game.state.world, initial.world);
  await game.surprise();
  assert.equal(game.run, initial);
  const before = game.state.bill;
  if (!before) assert.fail('Missing first Quick playbill');
  initial.score = 3007;
  initial.status = 'won';
  game.screen = 'results';
  await game.again();
  assert.notEqual(game.run, initial);
  assert.deepEqual(game.state.equipment, items(initial));
  assert.notEqual(game.state.seed, initial.seed);
  for (const key of ['opening', 'apex', 'finale'] as const)
    assert.notEqual(game.state.bill?.[key], before[key]);
  assert.equal(game.state.world, initial.world);
  assert.equal(game.state.phaseTime, 1.45);
  assert.equal(game.run?.score, 0);
  game.screen = 'results';
  await game.surprise();
  assert.notEqual(game.state.world, initial.world);
  assert.equal(game.state.phaseTime, 0);
  assert.ok(game.state.equipment.every((r) => !items(initial).includes(r)));
  assert.deepEqual(game.save.unlocked, unlocked);
  assert.deepEqual(game.save.run, saved);
  assert.deepEqual(game.save.parked, daily);
  game.home();
  game.startRun('tour');
  const tour = game.run;
  game.screen = 'results';
  await game.surprise();
  assert.equal(game.run, tour);
});

void test('cancelling before the curtain rises leaves the surprise in the deck', async (t) => {
  const { game, gate } = waitingCourse(t);
  const launch = game.surprise();
  if (!game.run) assert.fail();
  const first = game.quickDeck.draw(game.run.seed);
  const seed = game.run.seed;
  game.home();
  gate.resolve();
  await launch;
  assert.deepEqual(game.quickDeck.draw(seed), first);
  assert.equal(game.screen, 'home');
});

void test('Quick Play and home keyboard shortcut use the same rotating world and gear as Surprise', async (t) => {
  const { game, gate } = waitingCourse(t);
  gate.resolve();
  await game.start();
  const first = game.run;
  if (!first) assert.fail('No quick draw');
  checkDeal(first);
  game.home();
  game.action('primary');
  const next = game.run;
  if (!next) assert.fail('No keyboard draw');
  checkDeal(next);
  assert.notEqual(first.world, next.world);
  assert.equal(
    items(first).some((id) => items(next).includes(id)),
    false,
  );
});

void test('Free Play borrows zero to three perks and a power, including for Again and links', async (t) => {
  const { game, gate } = waitingCourse(t);
  gate.resolve();
  const tour = newRun('tour', 42);
  game.save.run = tour;
  const collection = game.save.unlocked.slice();
  for (const kit of [
    ['eject'],
    ['beans', 'honk'],
    ['feather', 'wings', 'dynamite'],
    ['spikes', 'beans', 'pinball', 'blackhole'],
  ]) {
    await game.start('reef', kit);
    const run = game.run;
    if (!run) assert.fail('Free setup rejected');
    assert.deepEqual(game.state.equipment, kit);
    assert.equal(game.state.world, 'reef');
    assert.notEqual(run.passives, kit);
    const invited = runFromChallenge(
      new URL(challengeUrl(run, 'https://example.org/')).search,
    );
    if (!invited) assert.fail('Rejected a chosen kit');
    assert.deepEqual(items(invited), kit);
    assert.equal(invited.world, 'reef');
    game.screen = 'results';
    await game.again();
    assert.deepEqual(game.state.equipment, kit);
    assert.equal(game.state.world, 'reef');
    game.home();
  }
  assert.deepEqual(game.save.run, tour);
  assert.deepEqual(game.save.unlocked, collection);
});

void test('a malformed selection spends neither a spin nor an attempt', async (t) => {
  const { game, gate } = waitingCourse(t);
  gate.resolve();
  for (const ids of [
    [],
    ['beans'],
    ['wings', 'eject', 'honk'],
    ['discount', 'spring'],
    ['beans', 'beans', 'eject'],
    ['beans', 'spikes', 'eyes', 'rubber', 'ghost'],
  ]) {
    await game.start('clock', ids);
    assert.equal(game.screen, 'home');
    assert.equal(game.run, null);
  }
});
