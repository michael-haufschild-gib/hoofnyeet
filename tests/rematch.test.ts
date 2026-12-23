import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  beginAttempt,
  newRun,
  sameChallenge,
  settleAttempt,
  dailyRecordKey,
} from '../lib/game/run';
import { restartChallenge } from '../lib/game/session/checkpoints';

void test('again keeps a zero-point Quick challenge in the same non-farm world at the original seed and assistance', () => {
  const run = newRun('quick', 0, true);
  run.world = 'moon';
  run.target = 0;
  beginAttempt(run, 'moon');
  settleAttempt(
    run,
    {
      distance: 201,
      style: 52,
      havoc: 1910,
      failed: false,
      bossHits: 0,
      disaster: 'Missed the moon',
    },
    run.pool,
  );
  const fresh = restartChallenge(run);
  assert.deepEqual(
    [fresh.world, fresh.assisted, fresh.seed, fresh.target],
    ['moon', true, 0, 0],
  );
  assert.deepEqual(
    [fresh.status, fresh.score, fresh.attempt],
    ['briefing', 0, 0],
  );
  assert.equal(run.status, 'won');
  assert.ok(run.score > 0);
});

void test('restarting a shared Grand Tour keeps the draw pool and rules but drops all earned gear and progress', () => {
  const run = newRun('tour', 229, true, '', 'one-flap', 'grand');
  run.pool = run.pool.slice(0, 6);
  run.target = 440;
  Object.assign(run, {
    attempt: 6,
    score: 775,
    stage: 4,
    status: 'lost',
    world: 'candy',
    passives: ['rocket'],
    ability: 'eject',
  });
  const fresh = restartChallenge(run);
  assert.equal(sameChallenge(run, fresh), true);
  assert.deepEqual(
    [fresh.stage, fresh.world, fresh.ability, fresh.passives, fresh.target],
    [0, 'farm', 'spring', [], 440],
  );
  fresh.pool.pop();
  assert.equal(run.pool.length, 6);
});

void test('restarting a dated daily reuses its leaderboard while an undated daily stays unranked', () => {
  const run = newRun('daily', undefined, false, '2026-12-14');
  run.target = 10;
  assert.equal(dailyRecordKey(restartChallenge(run)), 'v11:2026-12-14');
  run.dailyDate = undefined;
  const anonymous = restartChallenge(run);
  assert.equal(dailyRecordKey(anonymous), null);
  assert.equal(anonymous.seed, run.seed);
  assert.equal(anonymous.target, 10);
});
