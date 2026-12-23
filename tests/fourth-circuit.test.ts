import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dailyPairs,
  pairChoices,
  pairsForSeed,
  selectPairs,
  validCampaignRoute,
  validPairs,
} from '../lib/game/campaign';
import { CONTENT_VERSION, WORLDS, type WorldId } from '../lib/game/content';
import { QuickDeck } from '../lib/game/catalogue/quick-play';
import {
  availableWorlds,
  beginAttempt,
  challengeUrl,
  dailyRecordKey,
  newRun,
  runFromChallenge,
  sameChallenge,
  tourRecordKey,
  type RunState,
} from '../lib/game/run';
import { readCheckpoint } from '../lib/game/session/read-checkpoint';
import { restartChallenge } from '../lib/game/session/checkpoints';
import { defaultSave, readSave } from '../lib/game/storage';

const ids = (r: RunState) => availableWorlds(r).map(({ id }) => id);
const query = (r: RunState) =>
  new URL(challengeUrl(r, 'https://hoof.test/')).search;
const route = (r: RunState) =>
  [0, 3, 6].flatMap((stage) => ids({ ...r, stage }));
const date = (n: number) =>
  new Date(Date.UTC(2026, 11, 24 + n)).toISOString().slice(0, 10);

void test('v10 Quick invitations pin all eighteen old venues and exclude later destinations', () => {
  const quick = newRun('quick', 17, false, '', 'standard', 'classic', 10);
  assert.deepEqual(
    ids(quick),
    WORLDS.slice(0, 18).map((w) => w.id),
  );
  assert.equal(runFromChallenge(query(quick) + '&pairs=8'), null);
  for (const [index, { id }] of WORLDS.entries()) {
    const linked = runFromChallenge('?v=10&mode=quick&seed=17&world=' + id);
    if (index >= 18) {
      assert.equal(linked, null);
      assert.equal(beginAttempt(quick, id), false);
      continue;
    }
    if (!linked) assert.fail(id);
    assert.deepEqual(ids(linked), [id]);
    assert.equal(linked.contentVersion, 10);
  }
});

// Published v10 seed order, before the two flags acquired a fourth meaning.
const archive = [
  56, 0, 7, 40, 2, 21, 42, 16, 5, 24, 4, 35, 8, 6, 49, 10, 20, 33, 28, 32, 3,
  12, 34, 17, 14, 48, 1,
];

void test('the 27 archived ticket numbers still identify their original days and never fall through to v11', () => {
  for (const [index, mask] of archive.entries()) {
    for (const seed of [index, index + 27, index + 27000]) {
      assert.equal(pairsForSeed(seed, 10), mask);
      assert.equal(dailyPairs(date(seed), 10), mask);
    }
  }
  const fixed = runFromChallenge(
    '?v=10&mode=daily&pairs=56&date=2026-12-24&seed=3672535949&target=7500',
  );
  if (!fixed) assert.fail('Missing archived Christmas Eve');
  const replay = restartChallenge(fixed);
  assert.equal(fixed.contentVersion, 10);
  assert.equal(sameChallenge(fixed, replay), true);
  assert.equal(dailyRecordKey(replay), null);
  assert.deepEqual(
    route(replay),
    WORLDS.slice(12, 18).map(({ id }) => id),
  );
  assert.equal(runFromChallenge(query(replay).replace('v=10', 'v=11')), null);
  assert.equal(
    runFromChallenge(query(replay).replace('pairs=56', 'pairs=63')),
    null,
  );
});

void test('all 64 route masks survive v11 links and saves, including fourth pairs only in a future act', () => {
  assert.equal(CONTENT_VERSION, 11);
  const maps = new Set<string>();
  for (let mask = 0; mask < 64; mask++) {
    assert.equal(validPairs(mask), true);
    assert.equal(validPairs(mask, 10), archive.includes(mask));
    const run = newRun('tour', 0xffffffff, true, '', 'uninsured');
    selectPairs(run, mask);
    const ticket = query(run);
    const linked = runFromChallenge(ticket);
    if (!linked) assert.fail(ticket);
    assert.equal(linked.pairs ?? 0, mask);
    assert.equal(linked.seed, 0xffffffff);
    assert.equal(linked.contentVersion, 11);
    assert.equal(sameChallenge(linked, restartChallenge(linked)), true);
    assert.deepEqual(pairChoices(linked), []);
    assert.equal(tourRecordKey(linked), 'v11:classic:uninsured:assisted');
    const stops = route(linked);
    maps.add(stops.join(' '));
    assert.equal(stops.length, 6);
    const copy = readCheckpoint(linked, []);
    if (!copy) assert.fail('Lost save ' + ticket);
    assert.deepEqual(route(copy), stops);
    const older = ticket.replace('v=11', 'v=10');
    assert.equal(!!runFromChallenge(older), archive.includes(mask));
    if (!archive.includes(mask)) {
      assert.equal(readCheckpoint({ ...linked, contentVersion: 10 }, []), null);
      assert.equal(
        validCampaignRoute({ ...linked, contentVersion: 10 }),
        false,
      );
    }
  }
  assert.equal(maps.size, 64);
});

void test('malformed pair fields stay out of v11 links and saves before integer coercion', () => {
  const empty = newRun('tour', 109);
  const link = query(empty) + '&pairs=';
  for (const invalid of [
    0,
    '01',
    '1.0',
    '+1',
    '63&pairs=63',
    '00',
    64,
    4294967297,
    -1,
    NaN,
  ]) {
    assert.equal(runFromChallenge(link + invalid), null, String(invalid));
  }
  for (const pairs of [false, null, '9', -1, 9.1, 64, Infinity, 2 ** 32 + 9]) {
    assert.equal(validPairs(pairs), false);
    assert.equal(readCheckpoint({ ...empty, pairs }, []), null);
  }
});

void test('four UTC days include all 24 levels and 64 days span every route exactly once, even at the wrap', () => {
  for (const [i, pair] of [7, 0, 1, 6, 3, 4, 5, 2].entries()) {
    assert.equal(dailyPairs(date(i - 8)), pair);
  }
  let previous = route(newRun('daily', undefined, false, date(-1)));
  const seen = new Set<number>();
  const block = new Set<WorldId>();
  for (let day = 0; day <= 64; day++) {
    const utc = date(day);
    const run = newRun('daily', undefined, false, utc);
    const mask = run.pairs ?? 0;
    assert.equal(dailyRecordKey(run), 'v11:' + utc);
    assert.equal(mask, pairsForSeed(day));
    assert.equal(mask, dailyPairs(date(day + 64)));
    if (day < 64) assert.ok(!seen.has(mask));
    seen.add(mask);
    const stops = route(run);
    if (day === 0) {
      assert.equal(run.seed, 2282636964);
      assert.equal(mask, 63);
      assert.deepEqual(
        stops,
        WORLDS.slice(18).map(({ id }) => id),
      );
    }
    for (const id of stops) {
      assert.ok(!previous.includes(id), utc + ' repeated ' + id);
      block.add(id);
    }
    if (day % 4 === 3) {
      assert.equal(block.size, 24);
      block.clear();
    }
    previous = stops;
    // Alter the final pair only. The opening briefing remains plausible.
    const forged = { ...run, pairs: mask ^ 36 };
    assert.equal(dailyRecordKey(forged), null);
    assert.equal(runFromChallenge(query(forged)), null);
    assert.equal(readCheckpoint(forged, []), null);
  }
  assert.equal(seen.size, 64);
});

void test('the next six cards in an exhausted eighteen-world Quick bag are exactly the fourth circuit', () => {
  const original = WORLDS.slice(0, 18).map(({ id }) => id);
  let history = JSON.stringify([original, [], []]);
  const seen = new Set<WorldId>();
  for (let i = 0; i < 6; i++) {
    const deck = new QuickDeck();
    deck.remember({
      getItem: () => history,
      setItem: (_, next) => {
        history = next;
      },
    });
    const hand = deck.draw(17);
    const run = Object.assign(newRun('quick', 17), hand);
    const linked = runFromChallenge(query(run));
    if (!linked) assert.fail(hand.world);
    assert.deepEqual(ids(linked), [hand.world]);
    assert.equal(beginAttempt(linked), true);
    assert.equal(sameChallenge(restartChallenge(linked), linked), true);
    seen.add(linked.world);
    deck.played(hand);
  }
  assert.deepEqual(seen, new Set(WORLDS.slice(18).map(({ id }) => id)));
});

void test('a saved third Tour, fourth Daily, shared fourth pair and the full stamp book coexist across reloads', () => {
  const tour = newRun('tour', 31, false, '', 'standard', 'grand', 10);
  selectPairs(tour, 56);
  assert.equal(beginAttempt(tour, 'chapel'), true);
  const daily = newRun('daily', undefined, true, date(0));
  const linked = runFromChallenge(
    '?mode=tour&pool=0.1.2.3.4&v=11&seed=77&pairs=9&target=650',
  );
  if (!linked) assert.fail('Missing Toe Tag invitation');
  assert.equal(beginAttempt(linked, 'flume'), true);
  const stamps = WORLDS.flatMap(({ id }) =>
    ['flight', 'crash', 'boss'].map((kind) => id + ':' + kind),
  );
  const discoveries = WORLDS.flatMap(({ id, disasters }) =>
    disasters.map((_, i) => id + ':' + i),
  );
  const original = {
    ...defaultSave(),
    run: tour,
    parked: daily,
    linked,
    stamps,
    discoveries,
    quickRevision: 10,
    bestQuick: 33400,
    priorQuick: { v9: 10750 },
    daily: { 'v10:2026-12-24': 12340 },
    tourBests: { 'v10:grand:standard': 67890 },
  };
  const reload = (save: unknown) =>
    readSave({ getItem: () => JSON.stringify(save) });
  for (const restored of [reload(original), reload(reload(original))]) {
    const { run, parked, linked: match } = restored;
    if (!run || !parked || !match) assert.fail('Overwritten checkpoint');
    assert.equal(run.contentVersion, 10);
    assert.equal(run.world, 'chapel');
    assert.deepEqual(ids(run), ['chapel']);
    assert.equal(tourRecordKey(run), null);
    assert.equal(parked.world, 'morgue');
    assert.equal(dailyRecordKey(parked), 'v11:2026-12-24:assisted');
    assert.equal(match.world, 'flume');
    assert.equal(sameChallenge(match, linked), true);
    assert.equal(restored.quickRevision, 11);
    assert.equal(restored.bestQuick, 0);
    assert.deepEqual(restored.priorQuick, { v9: 10750, v10: 33400 });
    assert.deepEqual(restored.tourBests, original.tourBests);
    assert.deepEqual(restored.daily, original.daily);
    assert.deepEqual(restored.stamps, stamps);
    assert.deepEqual(restored.discoveries, discoveries);
  }
});
