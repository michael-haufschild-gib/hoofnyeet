import test from 'node:test';
import assert from 'node:assert/strict';
import { pair } from './support/save-tabs';

void test('a background tab cannot turn on noise or gore again when banking a score', (t) => {
  const { first, tab, reload } = pair(t);
  const second = tab().game;
  first.setPreference('effects', false);
  first.setPreference('gentle', true);
  first.setPreference('reduced', true);
  second.setPreference('music', false);
  second.save.best = 871;
  second.persist();
  const saved = reload();
  assert.equal(saved.best, 871);
  assert.equal(saved.music, false);
  assert.equal(saved.effects, false);
  assert.equal(saved.gentle, true);
  assert.equal(saved.reduced, true);
  assert.equal(second.save.gentle, false);
  assert.equal(second.audio.effects, true);
  first.setPreference('effects', true);
  assert.equal(reload().effects, true);
  assert.equal(reload().music, false);
});

void test('a different campaign and key map survive an older tab starting Quick', (t) => {
  const { first, tab, reload } = pair(t);
  const stale = tab().game;
  first.startRun('tour');
  first.selectCampaign('grand');
  first.setPreference('primaryKey', 'KeyR');
  first.setPreference('secondaryKey', 'ArrowLeft');
  stale.startRun('quick');
  stale.refreshProgress();
  assert.deepEqual(
    [stale.save.primaryKey, stale.save.secondaryKey],
    ['ArrowLeft', 'ArrowRight'],
  );
  stale.home();
  assert.equal(reload().campaign, 'grand');
  assert.deepEqual(
    [reload().primaryKey, reload().secondaryKey],
    ['KeyR', 'ArrowLeft'],
  );
  // The pair must change together or both actions could become ArrowLeft.
  stale.setPreference('secondaryKey', 'KeyB');
  assert.deepEqual(
    [reload().primaryKey, reload().secondaryKey],
    ['ArrowLeft', 'KeyB'],
  );
  assert.equal(reload().campaign, 'grand');
});

void test('a denied write cannot drop a deliberate change on the next successful save', (t) => {
  const { first, tab, reload, store } = pair(t);
  const blocked = tab().game;
  first.setPreference('reduced', true);
  store.readable = false;
  blocked.setPreference('effects', false);
  store.readable = true;
  first.setPreference('music', false);
  blocked.setPreference('gentle', true);
  const saved = reload();
  assert.equal(saved.music, false);
  assert.equal(saved.effects, false);
  assert.equal(saved.gentle, true);
  assert.equal(saved.reduced, true);
});
