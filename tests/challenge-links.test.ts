import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTENT_VERSION, RELICS, WORLDS } from '../lib/game/content';
import * as runs from '../lib/game/run';

const origin = 'https://horse.test/arena/?seed=999&mode=tour#old-attempt';
const version = `v=${CONTENT_VERSION}`;
const result = {
  distance: 321.55,
  style: 80,
  havoc: 123,
  bossHits: 0,
  failed: false,
  disaster: 'Under investigation',
};

function openChallenge(query: string) {
  const run = runs.runFromChallenge(query);
  if (!run) assert.fail(`Rejected valid challenge ${query}`);
  return run;
}

void test('Quick Play links replay the chosen level, tapping mode and exact score on every world', () => {
  for (const { id } of WORLDS) {
    for (const assisted of [false, true]) {
      const run = runs.newRun('quick', assisted ? 0xffffffff : 0, assisted);
      assert.equal(runs.beginAttempt(run, id), true);
      assert.equal(runs.settleAttempt(run, result, []), true);
      const url = new URL(runs.challengeUrl(run, origin));
      assert.equal(url.searchParams.get('world'), id);
      assert.equal(url.pathname, '/arena/');
      assert.equal(url.hash, '');
      assert.equal(runs.parseChallenge(url.search)?.world, id);
      const friend = openChallenge(url.search);
      assert.equal(friend.seed, run.seed);
      assert.equal(friend.assisted, assisted);
      assert.equal(friend.world, id);
      assert.equal(friend.target, 3419);
      assert.equal(friend.score, 0);
      assert.deepEqual(
        runs.availableWorlds(friend).map((w) => w.id),
        [id],
      );

      const other = id === 'farm' ? 'moon' : 'farm';
      assert.equal(runs.beginAttempt(friend, other), false);
      assert.equal(friend.attempt, 0);
      assert.equal(runs.beginAttempt(friend), true);
      const second = { ...result, style: result.style + 100 };
      assert.equal(runs.settleAttempt(friend, second, []), true);
      assert.equal(friend.score, runs.attemptScore(second));
      assert.equal(friend.score - friend.target, 100);
      const reply = new URL(runs.challengeUrl(friend, origin));
      assert.equal(runs.parseChallenge(reply.search)?.target, friend.score);
    }
  }
});

void test('legacy Quick links default to Farm and a zero target still identifies a shared attempt', () => {
  const query = `?${version}&mode=quick&seed=0`;
  const old = openChallenge(query);
  const explicit = openChallenge(query + '&world=farm&target=0&assist=0');
  assert.equal(old.world, 'farm');
  assert.equal(old.target, 0);
  assert.equal(runs.sameChallenge(old, explicit), true);
  assert.equal(runs.sameChallenge(old, runs.newRun('quick', 0)), false);
  assert.equal(runs.sameChallenge(old, { ...old, world: 'office' }), false);
  assert.equal(runs.runFromChallenge(query + '&world=missing'), null);
});

void test('shared tours start fresh with the same rules, campaign, assisted tapping and private draw pool', () => {
  for (const campaign of ['classic', 'grand'] as const)
    for (const rules of ['standard', 'one-flap', 'uninsured'] as const)
      for (const assisted of [true, false]) {
        const run = runs.newRun(
          'tour',
          118,
          assisted,
          undefined,
          rules,
          campaign,
        );
        run.pool = ['ghost', 'spring', 'beans', 'honk', 'wings', 'eyes'];
        assert.equal(runs.beginAttempt(run, 'candy'), true);
        assert.equal(runs.settleAttempt(run, result, []), true);
        const url = new URL(runs.challengeUrl(run, origin));
        const friend = openChallenge(url.search);
        assert.equal(friend.campaign, campaign);
        assert.equal(friend.rules, rules);
        assert.equal(friend.assisted, assisted);
        assert.equal(friend.insurance, run.insurance);
        assert.equal(friend.target, run.score);
        assert.equal(friend.attempt, 0);
        assert.equal(friend.status, 'briefing');
        assert.deepEqual(friend.pool, run.pool);
        assert.deepEqual(runs.offers(friend, []), run.offers);
      }
});

void test('reopening a link only resumes a checkpoint for that exact challenge', () => {
  const run = runs.newRun('tour', 10, true, undefined, 'uninsured', 'grand');
  run.pool = ['spring', 'feather', 'wings', 'beans', 'loose'];
  run.score = 9000;
  const shared = openChallenge(new URL(runs.challengeUrl(run, origin)).search);
  const saved = structuredClone(shared);
  runs.beginAttempt(saved, 'candy');
  runs.settleAttempt(saved, result, []);
  saved.pool.reverse();
  assert.equal(runs.sameChallenge(shared, saved), true);
  const duplicate = saved.pool[1];
  if (!duplicate) assert.fail('Expected a second relic in the saved pool');
  const mismatches: Partial<runs.RunState>[] = [
    { mode: 'daily' },
    { seed: 11 },
    { assisted: false },
    { target: 8999 },
    { target: undefined },
    { rules: 'standard' },
    { campaign: 'classic' },
    { contentVersion: CONTENT_VERSION - 1 },
    { pool: saved.pool.slice(0, -1) },
    { pool: [...saved.pool.slice(1), 'honk'] },
    { pool: [...saved.pool.slice(1), duplicate] },
  ];
  for (const mismatch of mismatches)
    assert.equal(runs.sameChallenge(shared, { ...saved, ...mismatch }), false);
});

void test('only a date carried by a matching daily link can earn a daily record', () => {
  const run = runs.newRun('daily', undefined, true, '2026-09-07');
  const url = new URL(runs.challengeUrl(run, origin));
  const shared = openChallenge(url.search);
  assert.equal(runs.dailyRecordKey(shared), runs.dailyKey('2026-09-07', true));
  assert.equal(
    runs.sameChallenge(shared, { ...shared, dailyDate: undefined }),
    false,
  );
  url.searchParams.set('date', '2026-09-08');
  assert.equal(runs.parseChallenge(url.search), null);
  const today = runs.newRun('daily');
  const undated = openChallenge(`?${version}&seed=${today.seed}`);
  assert.equal(undated.dailyDate, undefined);
  assert.equal(runs.dailyRecordKey(undated), null);
  assert.equal(runs.sameChallenge(undated, { ...today, target: 0 }), false);
});

void test('multiple identities in one URL are rejected even when both values agree', () => {
  const inputs = [
    runs.newRun('daily', undefined, true, '2026-09-07'),
    runs.newRun('tour', 118, false, undefined, 'one-flap', 'grand'),
    runs.newRun('quick', 12),
  ];
  for (const run of inputs) {
    run.score = 12;
    const url = new URL(runs.challengeUrl(run, origin));
    for (const [key, value] of url.searchParams) {
      const query = new URLSearchParams(url.search);
      query.append(key, value);
      assert.equal(runs.parseChallenge(query.toString()), null, key);
    }
    assert.equal(runs.parseChallenge(url.search + '&%73eed=7'), null);
    assert.equal(
      runs.parseChallenge(url.search + '&utm_source=chat')?.mode,
      run.mode,
    );
  }
});

void test('challenge numbers reject implicit conversions and invalid assistance flags', () => {
  for (const text of [
    '',
    ' ',
    '01',
    '+1',
    '-0',
    '-1',
    '1.1',
    '1e3',
    '0x10',
    'NaN',
    'Infinity',
  ]) {
    const encoded = encodeURIComponent(text);
    assert.equal(runs.parseChallenge(`?${version}&seed=${encoded}`), null);
    assert.equal(
      runs.parseChallenge(`?${version}&seed=0&target=${encoded}`),
      null,
    );
  }
  for (const suffix of [
    'seed=4294967296',
    'seed=1&target=1000000001',
    'seed=1&assist=',
    'seed=1&assist=true',
    'seed=1&assist=2',
  ])
    assert.equal(runs.parseChallenge(`?${version}&${suffix}`), null);
  assert.equal(
    runs.parseChallenge(`?${version}&seed=4294967295&target=1000000000`)
      ?.target,
    1e9,
  );
  for (const value of [-1, 1.5, Infinity, NaN, 1e9 + 1, null, '3', {}, []])
    assert.equal(runs.validChallengeTarget(value), false);
  assert.equal(runs.validChallengeTarget(0), true);
  assert.equal(runs.validChallengeTarget(1e9), true);
});

void test('mode-specific fields, dates and tour catalogue indices must be unambiguous', () => {
  for (const suffix of [
    'mode=quick&pool=0.1.2.3.4',
    'mode=quick&date=',
    'mode=quick&world=',
    'mode=quick&world=toString',
    'mode=quick&rules=uninsured',
    'mode=daily&world=farm',
    'mode=daily&campaign=grand',
    'mode=daily&date=',
    'mode=daily&pool=',
    'mode=tour&pool=0.1.2.3.4&world=farm',
    'mode=tour&pool=0.1.2.3.4&date=',
  ])
    assert.equal(
      runs.parseChallenge(`?${version}&seed=2&${suffix}`),
      null,
      suffix,
    );
  for (const pool of [
    '0.1.2.3',
    '0.01.2.3.4',
    '0.1..2.3.4',
    '0.1.2.3.4.',
    '0.1.2.3.3',
    '0.1.2.3.0x9',
    '0.1.2.3.4e0',
    `0.1.2.3.${RELICS.length}`,
  ])
    assert.equal(
      runs.parseChallenge(`?${version}&seed=2&mode=tour&pool=${pool}`),
      null,
      pool,
    );
  const stale = runs.newRun('quick', 5);
  stale.contentVersion = 7;
  const previous = openChallenge(
    new URL(runs.challengeUrl(stale, origin)).search,
  );
  assert.equal(previous.contentVersion, 7);
  assert.equal(previous.seed, stale.seed);
  stale.contentVersion = 6;
  assert.equal(
    runs.parseChallenge(new URL(runs.challengeUrl(stale, origin)).search),
    null,
  );
});
