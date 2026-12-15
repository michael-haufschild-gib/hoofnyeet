import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTENT_VERSION } from '../lib/game/content';
import {
  beginAttempt,
  dailyRecordKey,
  newRun,
  nextStage,
  recordTourBest,
  settleAttempt,
  takeRelic,
  tourRecordKey,
  type RunState,
} from '../lib/game/run';
import { defaultSave, readSave, writeSave } from '../lib/game/storage';

function resume(run: RunState) {
  const values = new Map<string, string>();
  const save = { ...defaultSave(), run };
  assert.equal(
    writeSave(save, { setItem: (key, text) => values.set(key, text) }),
    true,
  );
  const copy = readSave({ getItem: (key) => values.get(key) ?? null }).run;
  if (!copy) assert.fail('Playable checkpoint discarded');
  return copy;
}

function bank(run: RunState) {
  assert.equal(beginAttempt(run), true);
  const clear = {
    distance: 888,
    style: 420,
    havoc: 2100,
    bossHits: 9,
    badges: 3,
    skill: 2,
    failed: false,
    disaster: 'Matinee',
  };
  assert.equal(settleAttempt(run, clear, run.pool), true);
}

function advance(run: RunState) {
  const pick = run.offers[0];
  if (!pick) assert.fail('Missing seeded equipment');
  assert.equal(takeRelic(run, pick, run.passives[0]), true);
  assert.equal(nextStage(run), true);
}

function win(run: RunState) {
  for (let stage = 0; stage < 18 && run.status !== 'won'; stage++) {
    if (run.status === 'pitstop') advance(run);
    bank(run);
  }
  assert.equal(run.status, 'won');
  return run;
}

void test('a converted Daily keeps its score after reloading but cannot replace a fresh Tour record', () => {
  const daily = newRun('daily', undefined, false, '2026-12-15');
  bank(daily);
  const mixed = resume({ ...daily, contentVersion: 6 });
  assert.equal(mixed.mode, 'tour');
  assert.equal(mixed.contentVersion, CONTENT_VERSION);
  assert.equal(mixed.score, 11400);
  assert.equal(dailyRecordKey(mixed), null);
  advance(mixed);
  bank(mixed);
  const finished = win(resume(mixed));
  assert.equal(finished.score, 102600);
  assert.deepEqual(finished.history.slice(0, 1), daily.history);
  const old = { [`v${CONTENT_VERSION}:classic:standard`]: 50000 };
  assert.equal(recordTourBest(old, finished), old);
  assert.equal(tourRecordKey(finished), null);
});

void test('mixed Grand Tour totals survive a second migration and stay separate from current assisted one-flap tours', () => {
  const grand = newRun('tour', 441, true, undefined, 'one-flap', 'grand');
  bank(grand);
  const mixed = resume({ ...grand, contentVersion: 5 });
  const old = { [`v${CONTENT_VERSION}:grand:one-flap:assisted`]: 73000 };
  const finished = win(resume(mixed));
  assert.equal(finished.score, 205200);
  assert.equal(finished.history.length, 18);
  assert.equal(recordTourBest(old, finished), old);
  const current = win(resume(grand));
  assert.deepEqual(recordTourBest(old, current), {
    [`v${CONTENT_VERSION}:grand:one-flap:assisted`]: 205200,
  });
});

void test('an old unplayed briefing can still earn a record by banking every event on the current course', () => {
  const previous = newRun('daily', undefined, false, '2026-12-14');
  const fresh = resume({ ...previous, contentVersion: 6 });
  bank(fresh);
  const current = win(resume(fresh));
  assert.deepEqual(recordTourBest({}, current), {
    [`v${CONTENT_VERSION}:classic:standard`]: 102600,
  });
});
