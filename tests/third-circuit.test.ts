import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canSwitchPair,
  dailyIndex,
  dailyPairs,
  pairChoices,
  pairsForSeed,
  selectPairs,
  validCampaignRoute,
  validPairs,
} from '../lib/game/campaign';
import { WORLDS } from '../lib/game/content';
import {
  availableWorlds,
  beginAttempt,
  challengeUrl,
  dailyRecordKey,
  newRun,
  runFromChallenge,
  settleAttempt,
  type RunState,
} from '../lib/game/run';
import { menu } from './support/menu';
import { readCheckpoint } from '../lib/game/session/read-checkpoint';

const origin = 'https://hoof.test/';
const query = (r: RunState) => new URL(challengeUrl(r, origin)).search;
const ids = (r: RunState) => availableWorlds(r).map((w) => w.id);

function date(index: number) {
  return new Date(Date.UTC(2026, 11, 16 + index)).toISOString().slice(0, 10);
}

function booked(run: RunState) {
  return [0, 3, 6].flatMap((stage) => ids({ ...run, stage }));
}

function restore(value: unknown) {
  return readCheckpoint(value, []);
}

void test('one choice per act gives 27 distinct routes, with conflicting and oversized fields rejected before masking', () => {
  const legal = new Set<number>();
  for (const first of [0, 1, 8])
    for (const second of [0, 2, 16])
      for (const third of [0, 4, 32]) legal.add(first + second + third);
  assert.equal(legal.size, 27);
  const run = newRun('tour', 17);
  const base = query(run) + '&pairs=';
  for (let mask = 0; mask <= 64; mask++) {
    assert.equal(validPairs(mask), legal.has(mask));
    const invited = runFromChallenge(base + mask);
    if (!mask || !legal.has(mask)) {
      assert.equal(invited, null);
      continue;
    }
    if (!invited) assert.fail('Lost route ' + mask);
    assert.equal(invited.pairs, mask);
    assert.deepEqual(pairChoices(invited), []);
    assert.equal(restore(invited)?.pairs, mask);
  }
  for (const pairs of [
    null,
    true,
    false,
    '',
    '8',
    [],
    {},
    NaN,
    Infinity,
    -1,
    0.5,
    2 ** 32 + 8,
  ]) {
    assert.equal(validPairs(pairs), false);
    assert.equal(restore({ ...run, pairs }), null);
  }
  for (const pairs of [9, 18, 36, 63, 64, 2 ** 32]) {
    assert.equal(restore({ ...run, pairs }), null);
    assert.equal(validCampaignRoute({ ...run, pairs }), false);
    assert.deepEqual(ids({ ...run, pairs }), []);
    selectPairs(run, pairs);
    assert.equal(run.pairs, undefined);
    assert.equal(run.world, 'farm');
  }
});

void test('first v10 invitation can start on the third pair without accepting a mismatched checkpoint', () => {
  const tour = runFromChallenge(
    '?v=10&mode=tour&seed=17&pool=0.1.2.3.4&pairs=8',
  );
  if (!tour) assert.fail('Missing Glue invitation');
  assert.equal(tour.world, 'glue');
  assert.deepEqual(ids(tour), ['glue', 'chapel']);
  assert.equal(beginAttempt(tour, 'chapel'), true);
  assert.equal(restore(tour)?.world, 'chapel');
  for (const world of ['farm', 'reef', 'radio', 'uranus', 'invalid']) {
    assert.equal(restore({ ...tour, world }), null);
    assert.equal(restore({ ...tour, route: [world] }), null);
  }
  for (const contentVersion of [undefined, 2, 6]) {
    const older = { ...newRun('tour', 17), contentVersion };
    assert.equal(restore(older)?.world, 'farm');
    assert.equal(restore({ ...older, pairs: 4 }), null);
    assert.equal(restore({ ...older, pairs: 32 }), null);
  }
});

void test('v7–9 retain twelve Quick destinations and eight Tour routes including future acts', () => {
  for (const version of [7, 8, 9]) {
    const quick = newRun(
      'quick',
      17,
      false,
      '',
      'standard',
      'classic',
      version,
    );
    const base = '?v=' + version + '&mode=quick&seed=17';
    assert.equal(runFromChallenge(base)?.world, 'farm');
    assert.deepEqual(
      ids(quick),
      WORLDS.slice(0, 12).map((w) => w.id),
    );
    for (const { id } of WORLDS.slice(0, 12))
      assert.equal(runFromChallenge(base + '&world=' + id)?.world, id);
    for (const { id } of WORLDS.slice(12)) {
      assert.equal(runFromChallenge(base + '&world=' + id), null);
      assert.equal(beginAttempt(quick, id), false);
    }
    const tour = newRun('tour', 17, false, '', 'standard', 'classic', version);
    const link = query(tour) + '&pairs=';
    for (let pairs = 0; pairs < 8; pairs++) {
      assert.equal(pairsForSeed(120 + pairs, version), pairs);
      selectPairs(tour, pairs);
      assert.equal(restore(tour)?.pairs ?? 0, pairs);
      assert.equal(runFromChallenge(query(tour))?.pairs ?? 0, pairs);
    }
    selectPairs(tour, 0);
    for (const pairs of [8, 16, 32, 56]) {
      assert.equal(runFromChallenge(link + pairs), null);
      assert.equal(restore({ ...tour, pairs }), null);
      assert.equal(validCampaignRoute({ ...tour, pairs }), false);
      selectPairs(tour, pairs);
      assert.equal(tour.pairs, undefined);
    }
  }
  const current = newRun('quick', 17);
  assert.equal(ids(current).length, 18);
  assert.equal(runFromChallenge(query(current) + '&pairs=8'), null);
});

void test('through 23 December every published Daily keeps its route and older revisions retain it across future years', () => {
  const old = [7, 0, 1, 6, 3, 4, 5, 2];
  for (const day of [
    -1,
    ...Array.from({ length: 35 }, (_, i) => i),
    400,
    3000,
  ]) {
    assert.equal(dailyIndex(date(day)), day);
    for (const version of [7, 8, 9, 10]) {
      if (version === 10 && day >= 8) continue;
      const daily = newRun(
        'daily',
        undefined,
        false,
        date(day),
        'standard',
        'classic',
        version,
      );
      const expected = day < 0 || version === 7 ? 0 : old[day % 8];
      assert.equal(daily.pairs ?? 0, expected);
      const invited = runFromChallenge(query(daily));
      const copy = restore(daily);
      if (!invited || !copy)
        assert.fail('Missing Daily ' + version + '/' + day);
      for (const run of [invited, copy]) {
        assert.equal(run.contentVersion, version);
        assert.equal(run.pairs ?? 0, expected);
        assert.deepEqual(booked(run), booked(daily));
        assert.equal(
          dailyRecordKey(run),
          version === 10 ? 'v10:' + date(day) : null,
        );
      }
    }
  }
});

void test('24 December opens a Daily with three new pairs, then rotates all 27 routes without repeating any adjacent stop', () => {
  assert.equal(dailyPairs('2026-12-24'), 56);
  const first = newRun('daily', undefined, false, '2026-12-24');
  assert.deepEqual(booked(first), [
    'glue',
    'chapel',
    'vault',
    'radio',
    'hatchery',
    'uranus',
  ]);
  const masks = new Set<number>();
  const block = new Set<string>();
  let previous = booked(newRun('daily', undefined, false, '2026-12-23'));
  for (let index = 0; index < 27; index++) {
    const utc = date(index + 8);
    const run = newRun('daily', undefined, false, utc);
    const worlds = booked(run);
    masks.add(run.pairs ?? 0);
    for (const id of worlds) {
      assert.ok(!previous.includes(id));
      block.add(id);
    }
    if (index % 3 === 2) {
      assert.equal(block.size, 18);
      block.clear();
    }
    const invited = runFromChallenge(query(run));
    const restored = restore(run);
    if (!invited || !restored) assert.fail('Lost Daily ' + utc);
    for (const copy of [invited, restored]) {
      assert.equal(dailyRecordKey(copy), 'v10:' + utc);
      assert.deepEqual(booked(copy), worlds);
      assert.deepEqual(pairChoices(copy), []);
    }
    // Change only act three, leaving the opening briefing credible.
    const wrong =
      ((run.pairs ?? 0) & ~(4 | 32)) | ((run.pairs ?? 0) & 4 ? 32 : 4);
    const edited = { ...run, pairs: wrong };
    assert.equal(dailyRecordKey(edited), null);
    assert.equal(restore(edited), null);
    assert.equal(runFromChallenge(query(edited)), null);
    assert.equal(dailyPairs(date(index + 35)), run.pairs ?? 0);
    previous = worlds;
  }
  assert.equal(masks.size, 27);
  assert.ok(booked(first).every((id) => !previous.includes(id)));
  const omitted = new URL(challengeUrl(first, origin));
  omitted.searchParams.delete('pairs');
  assert.equal(runFromChallenge(omitted.search), null);
  assert.equal(restore({ ...first, world: 'farm', pairs: undefined }), null);
  const undated = runFromChallenge('?v=10&mode=daily&seed=' + first.seed);
  if (!undated) assert.fail('Lost unranked Daily');
  assert.equal(dailyRecordKey(undated), null);
  assert.equal(undated.pairs, undefined);
  assert.equal(runFromChallenge(query(undated) + '&pairs=56'), null);
});

void test('a pristine Tour offers all three pairs, persists selection and refuses switches during loading and retries', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.startRun('tour');
  const run = game.run;
  if (!run) assert.fail('No run');
  game.switchPair(1);
  assert.deepEqual(ids(run), ['reef', 'feast']);
  assert.equal(run.world, 'reef');
  game.ready = false;
  game.switchPair(8);
  game.ready = true;
  assert.equal(run.world, 'reef');
  game.home();
  game.switchPair(8);
  await game.resumeRun();
  const resumed = game.run;
  if (!resumed) assert.fail('Lost switched briefing');
  assert.deepEqual(ids(resumed), ['reef', 'feast']);
  assert.deepEqual(
    pairChoices(resumed).map((p) => p.worlds.map((w) => w.id)),
    [
      ['farm', 'candy'],
      ['reef', 'feast'],
      ['glue', 'chapel'],
    ],
  );
  game.switchPair(8);
  assert.deepEqual(ids(resumed), ['glue', 'chapel']);
  assert.equal(resumed.world, 'glue');
  assert.equal(restore(resumed)?.pairs, 8);
  for (const stale of [8, -1, NaN, 0.5, 9, 10, 17, 16, 4, 32, 2 ** 32]) {
    game.switchPair(stale);
    assert.equal(resumed.world, 'glue');
    assert.equal(resumed.pairs, 8);
  }
  game.switchPair(0);
  assert.deepEqual(ids(resumed), ['farm', 'candy']);
  assert.equal(resumed.world, 'farm');
  assert.equal(
    new URL(challengeUrl(resumed, origin)).searchParams.has('pairs'),
    false,
  );
  assert.equal(beginAttempt(resumed, 'candy'), true);
  const miss = {
    distance: 0,
    style: 0,
    havoc: 0,
    bossHits: 0,
    failed: true,
    disaster: 'Post',
  };
  assert.equal(settleAttempt(resumed, miss, resumed.pool), true);
  game.switchPair(8);
  assert.equal(resumed.world, 'candy');
  assert.equal(resumed.insurance, 2);
  assert.deepEqual(pairChoices(resumed), []);
  assert.equal(canSwitchPair({ ...run, target: 0 }), false);
  assert.equal(canSwitchPair(newRun('quick')), false);
  assert.equal(canSwitchPair(newRun('daily')), false);
});

void test('personal v7–9 checkpoints switch twice to return to their original pair', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  for (const version of [7, 8, 9]) {
    const run = restore(
      newRun('tour', 17, false, '', 'standard', 'grand', version),
    );
    if (!run) assert.fail('Missing old checkpoint');
    game.run = run;
    game.screen = 'briefing';
    assert.deepEqual(
      pairChoices(run).map((p) => p.worlds.map((w) => w.id)),
      [
        ['farm', 'candy'],
        ['reef', 'feast'],
      ],
    );
    game.switchPair(8);
    assert.deepEqual(ids(run), ['farm', 'candy']);
    game.switchPair(1);
    assert.deepEqual(ids(run), ['reef', 'feast']);
    assert.deepEqual(
      pairChoices(run).map((p) => p.mask),
      [0, 1],
    );
    game.switchPair(0);
    assert.deepEqual(ids(run), ['farm', 'candy']);
    assert.equal(run.pairs, undefined);
    assert.equal(run.contentVersion, version);
  }
});
