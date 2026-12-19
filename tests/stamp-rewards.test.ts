import assert from 'node:assert/strict';
import test from 'node:test';
import { stampTotals, type StampId } from '../lib/game/catalogue/mastery';
import { readSave, STORAGE_KEY } from '../lib/game/storage';
import { completeRound } from '../lib/game/session/session-progress';
import { pair } from './support/save-tabs';
import { stamps, bosses, outing } from './support/stamp-books';

function restore(raw: unknown) {
  return readSave({
    getItem: (key) => (key === STORAGE_KEY ? JSON.stringify(raw) : null),
  });
}

void test('career stamps migrate empty and unknown, nested or duplicate claims never inflate the count', () => {
  for (const version of [1, 2]) {
    const old = restore({
      version,
      rounds: 17,
      best: 900,
      hats: ['disco', 'party'],
    });
    assert.deepEqual(old.stamps, []);
    assert.deepEqual(old.hats, ['helmet', 'disco', 'party']);
    assert.equal(old.rounds, 17);
  }
  const junk = [
    null,
    {},
    2,
    ['farm:boss'],
    'constructor',
    '__proto__',
    'farm:x',
    'xx:boss',
    'reef:boss:boss',
  ];
  const invalid = restore({
    version: 2,
    stamps: [...junk, 'farm:boss', 'farm:boss'],
    hats: ['crown', 'godhead', 'aquarium', 'choir', 'parasite'],
    hat: 'choir',
  });
  assert.deepEqual(invalid.stamps, ['farm:boss']);
  assert.deepEqual(invalid.hats, ['helmet', 'crown']);
  assert.equal(invalid.hat, 'helmet');
  assert.deepEqual(
    restore({ version: 2, stamps: { farm: 'boss' } }).stamps,
    [],
  );
  const all = restore({
    version: 2,
    stamps: [...junk, ...stamps, ...stamps],
    hat: 'godhead',
  });
  assert.deepEqual(all.stamps, stamps);
  assert.equal(all.hat, 'godhead');
  assert.deepEqual(restore(all), all);
});

void test('three unique marks unlock the first hat, then only three, six and twelve unique boss wins pay', () => {
  const side = stamps.filter((s) => !s.endsWith(':boss'));
  assert.deepEqual(restore({ version: 2, stamps: side.slice(0, 2) }).hats, [
    'helmet',
  ]);
  assert.deepEqual(restore({ version: 2, stamps: side }).hats, [
    'helmet',
    'parasite',
  ]);
  for (let count = 0; count <= bosses.length; count++) {
    const owned = bosses.slice(0, count);
    const repeat = [...owned, ...owned, ...owned];
    const current = restore({ version: 2, stamps: repeat });
    assert.equal(stampTotals(repeat).boss, count);
    assert.equal(current.hats.includes('parasite'), count >= 3);
    assert.equal(current.hats.includes('aquarium'), count >= 3);
    assert.equal(current.hats.includes('choir'), count >= 6);
    assert.equal(current.hats.includes('godhead'), count >= 12);
    assert.deepEqual(current.stamps, owned);
  }
});

void test('concurrent tabs retain unique stamps and grant a hat crossed only by their union', (t) => {
  const { first, tab, reload } = pair(t);
  const second = tab().game;
  first.save.stamps = ['farm:boss', 'candy:boss'];
  second.save.stamps = ['reef:boss', 'farm:boss'];
  first.persist();
  second.persist();
  const merged = reload();
  assert.deepEqual([...merged.stamps].sort(), [
    'candy:boss',
    'farm:boss',
    'reef:boss',
  ]);
  assert.deepEqual(second.save.hats, ['helmet', 'parasite', 'aquarium']);
  assert.deepEqual(second.save.hats, merged.hats);
  assert.equal(merged.rounds, 0);
  assert.equal(merged.wins, 0);
});

void test('results publish only newly earned stamps and replayed settlement cannot bank them twice', (t) => {
  const { tab, reload } = pair(t);
  const { game: first, screens } = tab();
  const { s, run } = outing('reef', 'flight', true);
  first.state = s;
  first.run = run;
  first.screen = 'game';
  first.attemptAppearance = {
    hat: 'helmet',
    ponyId: 'buttercup',
    reduced: true,
    gentle: true,
  };
  const owned: StampId = 'reef:flight';
  first.save.stamps = [owned];
  completeRound(first);
  first.publish();
  assert.deepEqual(screens.at(-1)?.newStamps, ['reef:crash']);
  assert.deepEqual(first.newStamps, ['reef:crash']);
  assert.deepEqual(reload().stamps, ['reef:flight', 'reef:crash']);
  completeRound(first);
  assert.equal(reload().rounds, 1);
  assert.deepEqual(first.newStamps, ['reef:crash']);
  assert.equal(run.score, Math.round(s.distance * 10 + s.style + s.havoc));
  assert.equal(run.insurance, 3);
});
