import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultSave,
  finishRound,
  readSave,
  STORAGE_KEY,
} from '../lib/game/storage';
import { attemptScore, newRun, runFromChallenge } from '../lib/game/run';
import { createGame } from '../lib/game/game-state';
import { reconcileProgress } from '../lib/game/session/checkpoints';

function reload(data: unknown) {
  const item = JSON.stringify(data);
  return readSave({
    getItem: (k: string) => (k === STORAGE_KEY ? item : null),
  });
}

void test('shorter but cleaner Quick play sets a points record independent of distance and can survive another tab', () => {
  const before = defaultSave();
  const quick = newRun('quick', 47);
  const state = createGame();
  state.launched = true;
  state.contentVersion = quick.contentVersion;
  state.distance = 1859.1;
  state.style = 2845;
  state.havoc = 2435;
  const high = finishRound(before, state, quick);
  assert.equal(high.bestQuick, 23871);
  state.distance = 1651;
  state.style = 3250;
  state.havoc = 4572;
  const lower = finishRound(high, state, quick);
  assert.equal(lower.best, high.best);
  assert.equal(lower.bestQuick, 24332);
  assert.equal(attemptScore(state), 24332);
  assert.equal(reload(lower).bestQuick, 24332);
  const other = defaultSave();
  other.best = 2012;
  reconcileProgress(other, { before, incoming: lower }, null);
  assert.deepEqual([other.best, other.bestQuick], [2012, 24332]);
});

void test('a wall crash cannot take the Quick points record and poor or old saves default to zero', () => {
  const state = createGame();
  state.failed = true;
  state.havoc = 1220;
  const save = finishRound(defaultSave(), state, newRun('quick', 42));
  assert.equal(save.bestQuick, 0);
  assert.equal(reload({ version: 2, best: 400, bestStyle: 500 }).bestQuick, 0);
  for (const value of [1.4, -1, Number.MAX_SAFE_INTEGER * 2, '1000', {}])
    assert.equal(reload({ ...save, bestQuick: value }).bestQuick, 0);
});

void test('v7 Quick invitations can improve lifetime distance without moving current points across tabs', () => {
  const old = runFromChallenge(
    '?v=7&mode=quick&world=farm&seed=51&target=20300',
  );
  if (!old) assert.fail('Missing archived Quick invitation');
  const current = newRun('quick', 51);
  const state = createGame();
  const before = reload({
    ...defaultSave(),
    bestQuick: 20385,
    daily: { 'v7:2026-12-15': 60001 },
  });
  Object.assign(state, {
    distance: 2400,
    style: 600,
    havoc: 900,
    launched: true,
  });
  const now = finishRound(before, state, current);
  assert.equal(now.bestQuick, 25500);
  state.distance = 3200;
  for (const [run, version] of [
    [old, 7],
    [old, current.contentVersion],
    [current, 7],
    [current, undefined],
  ] as const) {
    state.contentVersion = version;
    const archived = reload(finishRound(before, state, run));
    assert.equal(archived.bestQuick, 20385);
    assert.equal(archived.best, 3200);
    assert.deepEqual(archived.daily, before.daily);
    for (const [local, incoming] of [
      [archived, now],
      [now, archived],
    ] as const) {
      const tab = reload(local);
      reconcileProgress(tab, { before, incoming: reload(incoming) }, old);
      const merged = reload(tab);
      assert.equal(merged.best, 3200);
      assert.equal(merged.bestQuick, 25500);
      assert.deepEqual(merged.daily, before.daily);
    }
  }
});

void test('an unversioned Quick trophy stays in its original bracket after a new run and tab merge', () => {
  const old = reload({ version: 2, bestQuick: 84000, best: 4000 });
  assert.equal(old.bestQuick, 0);
  assert.equal(old.best, 4000);
  assert.deepEqual(old.priorQuick, { v9: 84000 });
  const current = newRun('quick', 16);
  const game = Object.assign(createGame(), {
    distance: 500,
    style: 60,
    launched: true,
  });
  const played = reload(finishRound(old, game, current));
  assert.equal(played.bestQuick, 5060);
  assert.deepEqual(played.priorQuick, { v9: 84000 });
  const other = reload({ version: 2, bestQuick: 99000 });
  reconcileProgress(played, { before: old, incoming: other }, null);
  const restored = reload(played);
  assert.equal(restored.bestQuick, 5060);
  assert.deepEqual(restored.priorQuick, { v9: 99000 });
  assert.equal(restored.best, 4000);
});

void test('v9 Quick rematches keep their kit without setting a score on the next course', () => {
  const linked = runFromChallenge(
    '?v=9&mode=quick&world=office&seed=32&deal=30',
  );
  if (!linked) assert.fail('Missing version nine invitation');
  assert.equal(linked.ability, 'dentures');
  assert.equal(linked.contentVersion, 9);
  const game = {
    ...createGame(),
    contentVersion: 9,
    launched: true,
    distance: 3100,
  };
  const result = finishRound(defaultSave(), game, linked);
  assert.equal(result.bestQuick, 0);
  assert.equal(result.best, 3100);
});

void test('malformed or future Quick marks cannot appear in either collection bracket', () => {
  const restored = reload({
    version: 2,
    quickRevision: 88,
    bestQuick: 7000,
    priorQuick: {
      v9: -1,
      '9': 2,
      v8: 92,
      v11: 1000,
      v99: 5000,
      v09: 400,
      foo: 2,
    },
  });
  assert.equal(restored.bestQuick, 0);
  assert.deepEqual(restored.priorQuick, {});
});
