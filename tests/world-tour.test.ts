import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLDS } from '../lib/game/content';
import { KITS, kitFor } from '../lib/game/catalogue/kits';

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
    ],
  );
  const parts = new Set<string>();
  for (const [index, w] of WORLDS.entries()) {
    assert.equal(w.act, Math.floor(index / 2) % 3);
    const kit = kitFor(w.id);
    if (index < 6) {
      assert.equal(kit, undefined);
      continue;
    }
    if (!kit) assert.fail(w.name);
    assert.equal(w.art, '/arcade/' + w.id + '.webp');
    assert.deepEqual(Object.keys(kit), [
      'boss',
      'prop',
      'guest',
      'cargo',
      'stage',
      'bonus',
    ]);
    for (const part of Object.values(kit)) parts.add(part);
  }
  assert.equal(Object.keys(KITS).length, 12);
  assert.equal(parts.size, 72);
});
