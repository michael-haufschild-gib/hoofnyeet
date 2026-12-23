import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  campaignItinerary,
  canSwitchPair,
  campaignStep,
  pairChoices,
} from '../lib/game/campaign';
import {
  availableWorlds,
  beginAttempt,
  challengeUrl,
  dailyRecordKey,
  newRun,
  nextStage,
  runFromChallenge,
  sameChallenge,
  settleAttempt,
  takeRelic,
  tourRecordKey,
  type RunState,
} from '../lib/game/run';
import { defaultSave, finishRound, readSave } from '../lib/game/storage';
import { restartChallenge } from '../lib/game/session/checkpoints';
import { hashSeed, worldById } from '../lib/game/content';
import { createGame } from '../lib/game/simulation';
import { menu } from './support/menu';

const origin = 'https://hoof.test/';
const ids = (r: RunState) => availableWorlds(r).map((w) => w.id);
const open = (r: RunState) =>
  runFromChallenge(new URL(challengeUrl(r, origin)).search);
function saved(run: RunState) {
  return readSave({
    getItem: () => JSON.stringify({ ...defaultSave(), best: 1550, run }),
  });
}
const clear = {
  distance: 900,
  style: 850,
  havoc: 1890,
  failed: false,
  bossHits: 7,
  badges: 3,
  skill: 2,
  disaster: 'The show must go on',
};

function bank(r: RunState) {
  assert.equal(settleAttempt(r, clear, r.pool), true);
  if (r.status === 'won') return;
  const pick = r.offers[0];
  if (!pick) assert.fail('Missing relic');
  assert.equal(takeRelic(r, pick, r.passives[0]), true);
  assert.equal(nextStage(r), true);
}

void test('Grand alternates intact pairs, displays the forced partner and preserves every switched checkpoint and friend link', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.startRun('tour', 'grand');
  const r = game.run;
  if (!r) assert.fail('Missing fresh tour');
  const route = ['feast', 'reef', 'office', 'carnival', 'clock', 'gut'];
  assert.deepEqual(ids(r), ['farm', 'candy']);
  for (let stage = 0; stage < 18; stage++) {
    const { leg, act } = campaignStep(r);
    assert.equal(canSwitchPair(r), stage % 6 === 0);
    if (stage % 6 !== 0 || act !== 1)
      game.switchPair((r.pairs ?? 0) ^ (1 << act));
    assert.equal(r.pairs ?? 0, stage < 12 ? 1 : 5);
    const worlds = ids(r);
    assert.equal(worlds.length, stage % 6 === 0 ? 2 : 1);
    const world = worlds.at(-1);
    if (!world) assert.fail('Missing pair');
    assert.equal(world, route[leg]);
    assert.equal(beginAttempt(r, world), true);
    assert.equal(canSwitchPair(r), false);
    if (stage % 6 === 0)
      assert.equal(campaignItinerary(r)[leg + 1]?.world, route[leg + 1]);
    const copy: RunState | null = saved(r).run;
    if (!copy) assert.fail('Lost checkpoint at ' + stage);
    assert.equal(copy.pairs, r.pairs);
    assert.deepEqual(copy.route, r.route);
    assert.equal(canSwitchPair(copy), false);
    bank(r);
  }
  assert.equal(r.status, 'won');
  assert.equal(tourRecordKey(r), 'v11:grand:standard');
  const link = open(r);
  if (!link) assert.fail('Lost challenge');
  assert.deepEqual(ids(link), ['reef', 'feast']);
  assert.equal(link.pairs, 5);
  assert.equal(link.world, 'reef');
  assert.equal(canSwitchPair(link), false);
  assert.equal(sameChallenge(link, { ...link, pairs: 1 }), false);
  assert.equal(sameChallenge(link, restartChallenge(link)), true);
  assert.equal(restartChallenge(link).world, 'reef');
});

void test('older six-course saves, original v7 challenges and mixed exploration milestones keep their identity', () => {
  const legacy = runFromChallenge(
    '?v=7&mode=tour&campaign=grand&pool=0.1.2.3.4&seed=118&assist=0&target=10',
  );
  if (!legacy) assert.fail('Lost original challenge');
  assert.equal(legacy.pairs, undefined);
  assert.deepEqual(ids(legacy), ['farm', 'candy']);
  assert.equal(beginAttempt(legacy, 'candy'), true);
  assert.deepEqual(saved(legacy).linked?.route, ['candy']);
  assert.equal(campaignItinerary(legacy)[1]?.world, 'farm');
  for (const worlds of [
    ['farm', 'candy', 'office', 'carnival', 'moon', 'afterlife'],
    ['feast', 'candy', 'jurassic', 'opera', 'moon', 'clock'],
  ]) {
    const hat = readSave({
      getItem: () =>
        JSON.stringify({
          ...defaultSave(),
          discoveries: worlds.map((w) => w + ':0'),
        }),
    });
    assert.ok(hat.hats.includes('sausage'));
  }
  const save = defaultSave();
  save.discoveries = [
    'reef:0',
    'reef:1',
    'reef:2',
    'gut:1',
    'clock:3',
    'office:1',
    'farm:2',
  ];
  const state = createGame();
  state.world = 'reef';
  assert.equal(finishRound(save, state).hats.includes('sausage'), false);
  state.world = 'opera';
  assert.equal(finishRound(save, state).hats.includes('sausage'), true);
});

void test('v10 Tour masks fail closed on conflicting fields, malformed values and routes from the other circuit', () => {
  const run = newRun('tour', 37, false, '', 'standard', 'classic', 10);
  const base = new URL(challengeUrl(run, origin)).search + '&pairs=';
  for (const invalid of [
    '',
    ' ',
    '01',
    '0',
    '1&pairs=1',
    '2.0',
    '-1',
    '9',
    '18',
    '36',
    '64',
    '4294967296',
    'Infinity',
    'abc',
  ])
    assert.equal(runFromChallenge(base + invalid), null, invalid);
  assert.equal(runFromChallenge('?v=7&mode=quick&seed=1&pairs=1'), null);
  for (const pairs of ['1', null, false, -1, 1.5, 8, 2 ** 32, 1, 18]) {
    const corrupt = saved({ ...run, pairs } as RunState);
    assert.equal(corrupt.run, null, String(pairs));
    assert.equal(corrupt.best, 1550);
  }
  const a = runFromChallenge(base + '1');
  if (!a) assert.fail('Missing swapped challenge');
  assert.equal(beginAttempt(a, 'farm'), false);
  assert.equal(beginAttempt(a, 'reef'), true);
  assert.equal(saved({ ...a, route: ['farm'] }).linked, null);
  assert.equal(saved({ ...a, pairs: 0 }).linked, null);
  assert.equal(runFromChallenge('?v=7&mode=daily&seed=1&pairs=1'), null);
});

void test('every Daily route survives all nine events and restarts without changing ranks or allowing route edits', () => {
  const previous = newRun('daily', undefined, true, '2026-12-15');
  assert.deepEqual(ids(previous), ['farm', 'candy']);
  assert.equal(dailyRecordKey(previous), 'v11:2026-12-15:assisted');
  const circuit = new Set<number>();
  for (let day = 16; day < 24 + 64; day++) {
    const date = new Date(Date.UTC(2026, 11, day)).toISOString().slice(0, 10);
    const daily = newRun('daily', undefined, false, date);
    circuit.add(daily.pairs ?? 0);
    assert.equal(canSwitchPair(daily), false);
    assert.equal(dailyRecordKey(daily), 'v11:' + date);
    const linked = open(daily);
    if (!linked) assert.fail('Lost daily link');
    assert.deepEqual(ids(linked), ids(daily));
    assert.equal(linked.world, daily.world);
    assert.equal(restartChallenge(linked).pairs, daily.pairs);
    const wrong = ((daily.pairs ?? 0) % 7) + 1;
    const u = new URL(challengeUrl(daily, origin));
    u.searchParams.set('pairs', String(wrong));
    assert.equal(runFromChallenge(u.search), null);
    assert.equal(dailyRecordKey({ ...daily, pairs: wrong }), null);
    for (let i = 0; i < 9; i++) {
      assert.equal(beginAttempt(daily), true);
      assert.equal(saved(daily).run?.world, daily.world);
      bank(daily);
    }
    assert.equal(daily.status, 'won');
  }
  assert.equal(circuit.size, 64);
});

void test('a v7 tab still open past midnight shares and resumes the old course without claiming the new Daily record', () => {
  const active = newRun('daily', undefined, false, '2026-12-16');
  const url = new URL(challengeUrl(active, origin));
  assert.equal(url.searchParams.get('pairs'), '7');
  url.searchParams.delete('pairs');
  url.searchParams.set('v', '7');
  url.searchParams.set('seed', String(hashSeed('hoof-v7-2026-12-16')));
  const legacy = runFromChallenge(url.search);
  if (!legacy) assert.fail('Legacy link must remain playable');
  assert.deepEqual(ids(legacy), ['farm', 'candy']);
  assert.equal(dailyRecordKey(legacy), null);
  assert.equal(dailyRecordKey(active), 'v11:2026-12-16');
  assert.equal(sameChallenge({ ...active, target: 0 }, legacy), false);
  assert.equal(beginAttempt(legacy, 'candy'), true);
  bank(legacy);
  const restored = saved(legacy).linked;
  if (!restored) assert.fail('Lost yesterday’s build on reload');
  assert.equal(restored.score, legacy.score);
  assert.deepEqual(restored.route, ['candy']);
  assert.equal(dailyRecordKey(restored), null);
  const fresh = restartChallenge(restored);
  assert.deepEqual(ids(fresh), ['farm', 'candy']);
  assert.equal(dailyRecordKey(fresh), null);
  assert.equal(saved({ ...active, pairs: 0, world: 'farm' }).run, null);
});

void test('a bogus discovery cannot count toward the six-course hat', () => {
  const discoveries = [
    'reef:4',
    'office:',
    'moon:-1',
    'clock:2.3',
    'farm:1',
    'candy:2',
  ];
  const save = readSave({
    getItem: () => JSON.stringify({ ...defaultSave(), discoveries }),
  });
  assert.equal(save.hats.includes('sausage'), false);
});

const pairsByAct = [
  [
    ['farm', 'candy'],
    ['reef', 'feast'],
    ['glue', 'chapel'],
    ['morgue', 'flume'],
  ],
  [
    ['carnival', 'office'],
    ['jurassic', 'opera'],
    ['vault', 'radio'],
    ['aviary', 'crypt'],
  ],
  [
    ['moon', 'afterlife'],
    ['gut', 'clock'],
    ['hatchery', 'uranus'],
    ['noon', 'nebula'],
  ],
];

void test('returning players draw all 64 possible circuits and every chosen leg survives links and saves', (t) => {
  let seed = 1024;
  t.mock.method(Math, 'random', () => (seed + 0.5) / 0xffffffff);
  const { game } = menu();
  t.after(() => game.dispose());
  game.save.rounds = 1;
  for (const campaign of ['classic', 'grand'] as const) {
    const masks = new Set<number>();
    for (let index = 0; index < 64; index++) {
      seed = 1024 + index;
      game.startRun('tour', campaign);
      const run = game.run;
      if (!run) assert.fail('Missing returning player tour');
      assert.equal(run.seed, seed);
      const mask = run.pairs ?? 0;
      masks.add(mask);
      const linked = open(run);
      if (!linked) assert.fail('Invalid invitation');
      assert.equal(linked.pairs, run.pairs);
      assert.equal(sameChallenge(linked, restartChallenge(linked)), true);
      for (let stage = 0; stage < campaignStep(run).events; stage++) {
        const { act, leg } = campaignStep(run);
        const choices = ids(run);
        const circuit = [0, 1, 8, 9].indexOf((mask >> act) & 9);
        const pair = pairsByAct[act]?.[circuit];
        if (!pair) assert.fail('No course for act ' + act);
        assert.deepEqual(pairChoices(linked), []);
        if (stage % (campaign === 'grand' ? 6 : 3) === 0) {
          assert.deepEqual(choices, pair);
          assert.deepEqual(ids(linked), pair);
          const available = pairChoices(run);
          assert.equal(available.length, 4);
          for (let turn = 1; turn <= 4; turn++) {
            const jump = (circuit - turn + 4) % 4;
            const option = available[jump];
            if (!option) assert.fail('Missing pair preview');
            const preview = option.worlds;
            const next = pairsByAct[act]?.[jump];
            assert.deepEqual(
              preview.map((w) => w.id),
              next,
            );
            for (const w of preview) assert.equal(w, worldById(w.id));
            game.switchPair(option.mask);
            assert.deepEqual(ids(run), next);
            assert.equal(run.world, next?.[0]);
            assert.equal((run.pairs ?? 0) & ~(9 << act), mask & ~(9 << act));
          }
          assert.equal(run.pairs ?? 0, mask);
        } else {
          assert.deepEqual(pairChoices(run), []);
        }
        const world = choices.at(-1);
        if (!world) assert.fail('No partner on leg ' + leg);
        assert.equal(beginAttempt(run, world), true);
        assert.equal(beginAttempt(linked, world), true);
        if (campaign === 'grand') {
          assert.equal(world, pair[leg % 2 === 0 ? 1 : 0]);
          assert.equal(campaignItinerary(run)[act * 2 + 1]?.world, pair[0]);
        }
        assert.deepEqual(saved(run).run?.route, run.route);
        assert.deepEqual(saved(linked).linked?.route, run.route);
        bank(run);
        bank(linked);
        assert.deepEqual(run.offers, linked.offers);
      }
      assert.deepEqual(run.route, linked.route);
      assert.equal(run.status, 'won');
      assert.equal(linked.status, 'won');
      game.home();
    }
    assert.equal(masks.size, 64);
  }
});
