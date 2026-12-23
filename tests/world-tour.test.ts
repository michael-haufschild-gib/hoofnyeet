import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLDS } from '../lib/game/content';
import { KITS, isKitWorld, kitFor } from '../lib/game/catalogue/kits';
import { guestSheets, sheets } from '../lib/game/renderer/atlas';

void test('each extra course owns one isolated six-cell kit without changing the original world order', () => {
  assert.deepEqual(
    WORLDS.map((w) => w.id),
    [
      'farm',
      'candy',
      'carnival',
      'office',
      'moon',
      'afterlife',
      'reef',
      'feast',
      'jurassic',
      'opera',
      'gut',
      'clock',
      'glue',
      'chapel',
      'vault',
      'radio',
      'hatchery',
      'uranus',
      'morgue',
      'flume',
      'aviary',
      'crypt',
      'noon',
      'nebula',
    ],
  );
  const shared = new Set(Object.values(sheets).flatMap(Object.keys));
  const parts = new Set<string>();
  for (const [index, w] of WORLDS.entries()) {
    assert.equal(w.act, Math.floor(index / 2) % 3);
    const kit = kitFor(w.id);
    if (index < 6) {
      assert.equal(kit, undefined);
      continue;
    }
    if (!kit || !isKitWorld(w.id)) assert.fail(w.name);
    assert.deepEqual(
      Object.keys(guestSheets[`kit-${w.id}`]),
      Object.values(kit),
    );
    assert.equal(w.art, '/arcade/' + w.id + '.webp');
    assert.deepEqual(Object.keys(kit), [
      'boss',
      'prop',
      'guest',
      'cargo',
      'stage',
      'bonus',
    ]);
    for (const part of Object.values(kit)) {
      assert.ok(!shared.has(part), w.id + ' would replace shared ' + part);
      assert.ok(!parts.has(part), w.id + ' would replace guest ' + part);
      parts.add(part);
    }
  }
  assert.equal(Object.keys(KITS).length, 18);
  assert.equal(parts.size, 108);
});
