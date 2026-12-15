import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  beginAttempt,
  dailyRecordKey,
  runFromChallenge,
  settleAttempt,
  tourRecordKey,
} from '../lib/game/run';
import { savedRun } from '../lib/game/session/checkpoints';
import { readSave, writeSave, type SaveData } from '../lib/game/storage';
import { menu } from './support/menu';

// Gameplay fields from the v6 Daily generator after two clears. That build
// stored one run, used the hoof-v6 date seed and had no crowd counts.
function oldCourse() {
  const first = {
    distance: 888,
    style: 420,
    havoc: 2100,
    bossHits: 0,
    failed: false,
    disaster: 'Fence of no return',
  };
  const second = {
    distance: 940,
    style: 820,
    havoc: 930,
    bossHits: 0,
    failed: false,
    disaster: 'Flat-pack thoroughbred',
  };
  return JSON.stringify({
    version: 2,
    rounds: 2,
    assisted: true,
    controlsSeen: true,
    daily: { 'v6:2026-12-13:assisted': 180000 },
    tourBests: { 'v6:classic:standard:assisted': 210000 },
    run: {
      version: 2,
      contentVersion: 6,
      updatedDaily: false,
      mode: 'daily',
      campaign: 'classic',
      seed: 3992664915,
      stage: 1,
      world: 'farm',
      route: ['farm', 'farm'],
      passives: ['rubber'],
      ability: 'spring',
      insurance: 3,
      salvage: 171,
      score: 22550,
      status: 'pitstop',
      offers: ['tailwind', 'honk', 'acrobat'],
      rewardTaken: false,
      result: second,
      history: [first, second],
      attempt: 2,
      settledAttempt: 2,
      rerolls: 0,
      assisted: true,
      luckyUsed: false,
      rules: 'standard',
      dailyDate: '2026-12-14',
    },
  });
}

function reload(save: SaveData) {
  let fromDisk = '';
  assert.equal(
    writeSave(save, {
      setItem: (_, text) => {
        fromDisk = text;
      },
    }),
    true,
  );
  return readSave({ getItem: () => fromDisk });
}

void test('today’s Daily and the previous course survive each other’s saves without relabelling old points', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.save = readSave({ getItem: oldCourse });
  const older = savedRun(game.save, 'tour');
  if (!older) assert.fail('Lost converted Daily');
  assert.equal(older.score, 22550);
  assert.equal(older.updatedDaily, true);
  assert.equal(older.dailyDate, undefined);
  assert.equal(dailyRecordKey(older), null);
  assert.equal(
    runFromChallenge(
      '?v=6&mode=daily&date=2026-12-14&seed=3992664915&assist=1&target=22550',
    ),
    null,
  );
  await game.resumeRun('tour');
  assert.equal(game.screen, 'pitstop');
  game.home();
  game.startRun('daily');
  const today = game.snapshot().run;
  if (!today) assert.fail('No current course');
  assert.equal(today.mode, 'daily');
  // Every new run accepts a held gallop. Only the imported scores keep
  // their old assistance bracket.
  assert.equal(today.assisted, false);
  assert.equal(
    dailyRecordKey(today),
    `v${today.contentVersion}:${today.dailyDate}`,
  );
  assert.equal(beginAttempt(today), true);
  const finish = {
    distance: 720,
    style: 1650,
    havoc: 1200,
    bossHits: 8,
    badges: 3,
    failed: false,
    disaster: 'Roundabout',
  };
  assert.equal(settleAttempt(today, finish, today.pool), true);
  game.pitstop();
  game.home();
  game.save = reload(game.save);
  const current = savedRun(game.save, 'daily');
  assert.equal(current?.score, 10050);
  assert.deepEqual(savedRun(game.save, 'tour'), older);
  await game.resumeRun('tour');
  assert.equal(game.choose('tailwind'), true);
  game.home();
  const saved = reload(game.save);
  const kept = savedRun(saved, 'tour');
  if (!kept) assert.fail('Older progress vanished on reload');
  assert.deepEqual(kept.passives, ['rubber', 'tailwind']);
  assert.equal(kept.salvage, 171);
  assert.deepEqual(savedRun(saved, 'daily'), current);
  assert.deepEqual(saved.daily, { 'v6:2026-12-13:assisted': 180000 });
  assert.deepEqual(saved.tourBests, { 'v6:classic:standard:assisted': 210000 });
  assert.equal(tourRecordKey(kept), null);
});
