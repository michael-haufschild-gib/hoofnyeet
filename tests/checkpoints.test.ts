import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginAttempt, newRun, settleAttempt } from '../lib/game/run';
import { CONTENT_VERSION, RELICS } from '../lib/game/content';
import { defaultSave, readSave, type SaveData } from '../lib/game/storage';

const clear = {
  distance: 822,
  havoc: 1700,
  style: 938,
  bossHits: 12,
  failed: false,
  disaster: 'Heavy weather',
};

function restore(data: Partial<SaveData>) {
  return readSave({
    getItem: () => JSON.stringify({ ...defaultSave(), ...data }),
  });
}

void test('old checkpoints can cross revisions without making their daily score current', () => {
  const daily = newRun('daily', undefined, false, '2026-12-15');
  daily.contentVersion = 6;
  daily.pool = ['beans'];
  daily.target = 99;
  beginAttempt(daily);
  const { run, daily: scores } = restore({
    run: daily,
    daily: {
      'v6:2026-12-15': 35453,
      'v7:2026-12-15': 18839,
      'v777:2026-12-15': 5000,
      'v7:2026-11-31': 4567,
    },
  });
  assert.equal(run?.mode, 'tour');
  assert.equal(run?.updatedDaily, true);
  assert.equal(run?.contentVersion, CONTENT_VERSION);
  assert.equal(run?.target, undefined);
  assert.deepEqual(
    run?.pool,
    RELICS.map((relic) => relic.id),
  );
  assert.deepEqual(scores, { 'v6:2026-12-15': 35453, 'v7:2026-12-15': 18839 });
});

void test('stale free racks and truncated tour pools recover without a dead stop or a phantom target', () => {
  const tour = newRun('tour', 21);
  beginAttempt(tour);
  settleAttempt(tour, clear, tour.pool);
  Object.assign(tour, {
    offers: [],
    target: -5,
    pool: ['beans', 'beans', 'missing'],
  });
  const { run } = restore({ run: tour });
  assert.equal(run?.target, undefined);
  assert.deepEqual(run?.pool, defaultSave().unlocked);
  assert.equal(run?.offers.length, 3);
  assert.equal(run?.salvage, tour.salvage);
  assert.equal(run?.score, tour.score);
  assert.equal(run?.rewardTaken, false);
  assert.ok(
    run.offers.every((id) => run.pool.includes(id) && id !== run.ability),
  );
});

void test('a pit stop at the end of a completed tour cannot offer an impossible next event', () => {
  const tour = newRun('tour', 302);
  tour.stage = 8;
  tour.route = [
    'farm',
    'farm',
    'farm',
    'office',
    'office',
    'office',
    'moon',
    'moon',
    'moon',
  ];
  tour.history = Array.from({ length: 9 }, () => clear);
  tour.world = 'moon';
  tour.status = 'pitstop';
  assert.equal(restore({ run: tour }).run, null);
});

void test('one saved game can resume an earned Tour, a Daily and a friend challenge independently', async () => {
  const { checkpoint, savedRun } =
    await import('../lib/game/session/checkpoints');
  const save = defaultSave();
  const tour = newRun('tour', 42);
  beginAttempt(tour, 'candy');
  settleAttempt(tour, clear, tour.pool);
  checkpoint(save, tour);
  const daily = newRun('daily', undefined, true, '2026-12-15');
  beginAttempt(daily);
  checkpoint(save, daily);
  const friend = newRun('tour', 7, false, undefined, 'one-flap');
  friend.target = 0;
  beginAttempt(friend);
  checkpoint(save, friend);
  const other = newRun('tour', 2);
  other.target = 52213;
  checkpoint(save, other);
  tour.score++;
  const restored = restore(save);
  assert.equal(savedRun(restored, 'tour')?.status, 'pitstop');
  assert.equal(savedRun(restored, 'tour')?.score, tour.score - 1);
  assert.equal(savedRun(restored, 'daily')?.seed, daily.seed);
  assert.equal(restored.linked?.seed, 7);
  assert.equal(restored.linked?.target, 0);
  assert.equal(restored.linked?.status, 'briefing');
  checkpoint(restored, { ...daily, status: 'lost' });
  assert.equal(savedRun(restored, 'daily'), null);
  assert.equal(savedRun(restored, 'tour')?.world, 'candy');
  assert.equal(restored.linked?.target, 0);
  checkpoint(restored, { ...friend, status: 'won' });
  assert.equal(restored.linked, null);
  assert.equal(savedRun(restored, 'tour')?.status, 'pitstop');
});

void test('browsers without Object.hasOwn keep data after the landing collection', () => {
  const hasOwn = Object.hasOwn;
  const text = JSON.stringify({
    ...defaultSave(),
    landings: ['cartwheel', 'constructor'],
    campaign: 'grand',
    pony: 'pistachio',
    rounds: 23,
    best: 1234,
  });
  try {
    Reflect.deleteProperty(Object, 'hasOwn');
    const legacy = readSave({ getItem: () => text });
    assert.deepEqual(legacy.landings, ['cartwheel']);
    assert.equal(legacy.pony, 'pistachio');
    assert.equal(legacy.campaign, 'grand');
    assert.equal(legacy.best, 1234);
  } finally {
    Object.hasOwn = hasOwn;
  }
});

void test('impossible crowd counts are rejected without erasing a legitimate vintage result', () => {
  const run = newRun('tour', 51);
  beginAttempt(run);
  settleAttempt(run, clear, run.pool);
  const recovered = restore({ run });
  assert.equal(recovered.run?.history[0]?.style, clear.style);
  for (const badges of [-1, 1.5, 4, Infinity]) {
    const history = [{ ...clear, badges }];
    assert.equal(restore({ run: { ...run, history } }).run, null);
  }
});
