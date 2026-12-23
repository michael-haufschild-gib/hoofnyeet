import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTENT_VERSION, hashSeed } from '../lib/game/content';
import { casting, eventCast, type Playbill } from '../lib/game/acts/casting';
import {
  beginAttempt,
  challengeUrl,
  dailyRecordKey,
  newRun,
  nextStage,
  runFromChallenge,
  sameChallenge,
  settleAttempt,
  takeRelic,
  type RunState,
} from '../lib/game/run';
import { defaultSave, readSave } from '../lib/game/storage';
import { restartChallenge } from '../lib/game/session/checkpoints';

const roles = ['opening', 'apex', 'finale'] as const;
function daily(day: number) {
  const date = new Date(Date.UTC(2026, 11, 16 + day))
    .toISOString()
    .slice(0, 10);
  return newRun('daily', undefined, false, date);
}
function bills(day: number) {
  const run = daily(day);
  return Array.from({ length: 12 }, (_, attempt) =>
    eventCast({ ...run, attempt }),
  );
}
function different(a: Playbill, b: Playbill) {
  for (const role of roles) assert.notEqual(a[role], b[role], role);
}

void test('the new Daily rotates 72 different trios in every eight dates and never repeats a role on the next date or the next attempt', () => {
  for (let day = 0; day < 8; day++) {
    const today = bills(day),
      tomorrow = bills(day + 1);
    const week = Array.from({ length: 8 }, (_, i) =>
      bills(day + i).slice(0, 9),
    ).flat();
    assert.equal(new Set(week.map((x) => JSON.stringify(x))).size, 72);
    different(today[8]!, tomorrow[0]!);
    for (const [turn, bill] of today.entries()) {
      different(bill, tomorrow[turn]!);
      if (turn) different(bill, today[turn - 1]!);
      const stars =
        Number(bill.opening === 'inspector') +
        Number(bill.apex === 'witness') +
        Number(bill.finale === 'opera');
      assert.ok(stars <= 1);
    }
    for (const role of roles)
      for (const first of [0, 5])
        assert.equal(
          new Set(today.slice(first, first + 5).map((b) => b[role])).size,
          5,
        );
  }
});

const source = 'https://hoof.test/play';
function restore(run: unknown) {
  const save = readSave({
    getItem: () => JSON.stringify({ ...defaultSave(), run }),
  });
  return save.run ?? save.linked;
}

function pass(r: RunState, miss = false) {
  assert.equal(beginAttempt(r), true);
  assert.equal(
    settleAttempt(
      r,
      {
        distance: miss ? 0 : 980,
        style: 1500,
        havoc: 1650,
        failed: miss,
        bossHits: 9,
        badges: 3,
        skill: 2,
        disaster: 'Final curtain',
      },
      r.pool,
    ),
    true,
  );
  if (r.status !== 'pitstop') return;
  const choice = r.offers[0];
  if (!choice) assert.fail('Missing free pick');
  assert.equal(takeRelic(r, choice, r.passives[0]), true);
  assert.equal(nextStage(r), true);
}

void test('a friend, rematch and reloaded checkpoint see the same later acts including retries', () => {
  for (let index = 0; index < 8; index++) {
    const live = daily(index);
    const url = new URL(challengeUrl(live, source));
    assert.equal(url.searchParams.get('v'), String(CONTENT_VERSION));
    assert.equal(url.searchParams.has('cast'), false);
    const linked = runFromChallenge(url.search);
    if (!linked) assert.fail('Missing invitation');
    const rematch = restartChallenge(linked);
    assert.equal(sameChallenge(linked, rematch), true);
    for (let attempt = 0; attempt < 11; attempt++) {
      const restored = restore(linked);
      if (!restored) assert.fail('Lost stage ' + attempt);
      for (const copy of [linked, rematch, restored]) {
        assert.deepEqual(eventCast(copy), eventCast(live));
        assert.equal(dailyRecordKey(copy), dailyRecordKey(live));
        assert.equal(copy.attempt, attempt);
      }
      for (const copy of [live, linked, rematch])
        pass(copy, attempt === 1 || attempt === 6);
    }
    assert.equal(linked.status, 'won');
    assert.equal(linked.score, live.score);
    assert.equal(rematch.score, live.score);
  }
});

void test('v7 Daily invitations and checkpoints preserve original seeds, scores and casts without entering the current ladder', () => {
  for (const offset of [-9, -1, 0, 1, 2, 7, 8]) {
    const active = daily(offset);
    const date = active.dailyDate;
    const seed = hashSeed('hoof-v7-' + date);
    const query =
      '?v=7&mode=daily&date=' +
      date +
      '&seed=' +
      seed +
      '&assist=0&target=23000';
    const legacy = runFromChallenge(query);
    if (!legacy) assert.fail('Lost v7 invitation');
    pass(legacy);
    const current = restore(legacy);
    assert.deepEqual(current, legacy);
    for (const copy of [legacy, restartChallenge(legacy), current]) {
      if (!copy) assert.fail('Lost seeded course');
      assert.equal(copy.contentVersion, 7);
      assert.equal(copy.dailyDate, date);
      assert.equal(copy.pairs, undefined);
      assert.equal(copy.seed, seed);
      assert.equal(dailyRecordKey(copy), null);
      const reply = new URL(challengeUrl(copy, source));
      assert.equal(reply.searchParams.get('v'), '7');
      assert.equal(reply.searchParams.get('date'), date);
      assert.equal(reply.searchParams.has('cast'), false);
      assert.ok(runFromChallenge(reply.search));
      for (let attempt = 0; attempt < 18; attempt++)
        assert.deepEqual(
          eventCast({ ...copy, attempt }),
          casting(seed, attempt),
        );
    }
    assert.equal(
      sameChallenge(legacy, { ...legacy, contentVersion: 8 }),
      false,
    );
    assert.equal(runFromChallenge(query.replace('v=7', 'v=8')), null);
  }
});

void test('only a dated v8+ Daily gets calendar casting and its required route', () => {
  for (const run of [
    newRun('tour', 8),
    newRun('quick', 9),
    daily(-1),
    newRun('daily', 0),
  ]) {
    assert.deepEqual(eventCast(run), casting(run.seed, 0, run.contentVersion));
  }
  const active = daily(0);
  const url = new URL(challengeUrl(active, source));
  url.searchParams.delete('pairs');
  assert.equal(runFromChallenge(url.search), null);
  assert.equal(restore({ ...active, world: 'farm', pairs: undefined }), null);
});

void test('a retry dresses real gameplay and the incident recording with the revision and bill the invitation promised', async (t) => {
  const { waitingCourse } = await import('./support/waiting-course');
  const { game, gate } = waitingCourse(t);
  game.save.controlsSeen = true;
  gate.resolve();
  for (const revision of [7, 8, 9]) {
    const run = newRun(
      'daily',
      undefined,
      false,
      '2026-12-16',
      'standard',
      'classic',
      revision,
    );
    pass(run);
    pass(run, true);
    const expected = eventCast(run);
    assert.equal(run.attempt, 2);
    game.run = run;
    game.screen = 'briefing';
    await game.launch();
    assert.equal(run.attempt, 3);
    assert.equal(game.state.contentVersion, revision);
    assert.equal(game.shareRecording().contentVersion, revision);
    assert.deepEqual(game.state.bill, expected);
    assert.equal(game.state.world, revision === 7 ? 'farm' : 'reef');
    game.home();
  }
});

void test('a malformed lesson count cannot enter either the retry or the history of a saved Daily', () => {
  const run = daily(0);
  pass(run);
  pass(run, true);
  if (!run.result) assert.fail('No retry receipt');
  const result = { ...run.result };
  const previous = run.history[0];
  if (!previous) assert.fail('Missing opening event');
  for (const skill of [null, -1, 2.1, 11, 1e8, '1', [1], true]) {
    assert.equal(restore({ ...run, result: { ...result, skill } }), null);
    assert.equal(restore({ ...run, history: [{ ...previous, skill }] }), null);
  }
  for (const skill of [undefined, 0, 1, 2, 6, 7, 10]) {
    const copy = restore({ ...run, result: { ...result, skill } });
    if (!copy) assert.fail('Missing valid retry');
    assert.equal(copy.result?.skill, skill);
    assert.equal(copy.history.length, 1);
  }
});
