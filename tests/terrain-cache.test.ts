import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  RenderTexture,
  type GenerateTextureOptions,
  type TextureSource,
} from 'pixi.js';
import { theatre } from './renderer-theatre';
import { createGame } from '../lib/game/game-state';
import { paintTerrain } from '../lib/game/renderer/course-layer';
import type { WorldId } from '../lib/game/content';
import { EXPRESSIONS } from '../lib/game/equipment/expressions';
import { isFestive } from '../lib/game/festive/season';

async function trip(t: TestContext, scale: number) {
  const { r, restore } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const renderer = r.app.renderer;
  const uploads: TextureSource[] = [];
  let fail = false;
  t.mock.method(
    renderer.prepare,
    'upload',
    async (sources: TextureSource[]) => {
      uploads.push(...sources);
    },
  );
  const prints = t.mock.method(
    renderer,
    'generateTexture',
    (settings: GenerateTextureOptions) => {
      const strip = settings.frame?.width === 1024;
      if (strip && fail) throw new Error('Out of memory');
      return RenderTexture.create({
        width: settings.frame?.width ?? 16,
        height: settings.frame?.height ?? 16,
        resolution: settings.resolution ?? scale,
      });
    },
  );
  const prepare = (world: WorldId) => r.prepareLevel(world, 'pistachio');
  return {
    r,
    prints: () => prints.mock.callCount(),
    uploads,
    restore,
    prepare,
    adapt: () => {
      scale = 1;
    },
    fail: (flag: boolean) => {
      fail = flag;
    },
  };
}

void test('the ground extension warms once per print and returns at the camera edge without a seam', async (t) => {
  const { r, restore } = await trip(t, 2);
  const s = createGame();
  r.resize(390, 727);
  r.world.y = 550;
  const paint = () => {
    r.world.scale.set(r.zoom);
    paintTerrain(r, s, -32 / r.zoom);
    const tile = r.terrainTiles[0];
    if (!tile) assert.fail('Missing ground strip');
    const fill = r.groundBase.getBounds();
    assert.equal(tile.getBounds().maxY - fill.minY, 1);
    assert.ok(fill.maxY >= r.h && fill.minX <= 0 && fill.maxX >= r.w);
    return Number(r.groundBase.renderable);
  };
  assert.equal(r.groundBase.context.batchMode, 'no-batch');
  const first = paint();
  assert.equal(first, 1);
  assert.ok(r.groundBase.getBounds().minY > r.h + 2);
  assert.equal(first + paint() + paint(), 1);
  r.zoom = 0.5;
  assert.equal(paint(), 1);
  r.world.y += 5;
  assert.equal(paint(), 1);
  r.world.y += 1;
  assert.equal(paint(), 0);
  r.resize(390, 745);
  assert.equal(paint(), 1);
  r.resize(844, 273);
  assert.equal(paint(), 0);
  restore();
  assert.equal(paint(), 1);
  assert.equal(paint(), 0);
});

void test('the upload queue contains pictures, never the ground and recolours already printed by this context', async (t) => {
  const { r, prepare, uploads } = await trip(t, 2);
  await prepare('farm');
  if (!r.textures.head) assert.fail('Missing pony image');
  assert.ok(uploads.includes(r.textures.head.source));
  // In winter the bare ears for Santa's hat are recoloured too.
  const ears = isFestive() ? 1 : 0;
  assert.equal(r.paletteTextures.size, EXPRESSIONS.length + 13 + ears);
  assert.ok(
    [...r.paletteTextures.keys()].some((key) => key.endsWith(':flatButtercup')),
  );
  assert.equal(
    new Set([...r.paletteTextures.values()].map((t) => t.source)).size,
    9 + ears,
  );
  for (const picture of [
    ...r.terrainTextures.values(),
    ...r.paletteTextures.values(),
  ]) {
    assert.equal(picture.destroyed, false);
    assert.ok(
      !uploads.includes(picture.source),
      'duplicate upload of rendered pixels',
    );
  }
});

void test('both leg shapes warm in one coat print and release exactly once on restore', async (t) => {
  const { r, prepare, restore, prints } = await trip(t, 2);
  await prepare('farm');
  const warmed = prints();
  const legs = ['bentLeg', 'straightLeg', 'nearStraight', 'nearBent'] as const;
  const pair = legs.map((name) => {
    const base = r.textures[name];
    const ready = r.paletteTextures.get('pistachio:' + name);
    if (!base || !ready)
      assert.fail('Leg missing before the first stride: ' + name);
    assert.equal(r.ponyTexture(name, 'buttercup'), base);
    assert.equal(r.ponyTexture(name, 'pistachio'), ready);
    assert.notEqual(ready.source, base.source);
    assert.deepEqual(ready.orig, base.orig);
    return ready;
  });
  const [bent, straight] = pair;
  if (!straight || !bent) assert.fail('Missing leg pair');
  const { source } = straight;
  assert.ok(pair.every((t) => t.source === source));
  assert.equal(bent.source, source);
  assert.ok(straight.frame.bottom + 2 <= bent.frame.top);
  assert.ok(bent.frame.bottom <= source.height);
  assert.ok(
    source.width * source.height <=
      pair.reduce((n, leg) => n + leg.width * leg.height, 0),
  );
  await prepare('farm');
  assert.equal(prints(), warmed);
  const release = t.mock.method(source, 'destroy');
  restore();
  assert.equal(release.mock.callCount(), 1);
  assert.ok(pair.every((texture) => texture.destroyed));
  assert.equal(r.paletteTextures.size, 0);
  const before = prints();
  const replacement = r.ponyTexture('bentLeg', 'pistachio');
  assert.notEqual(replacement.source, source);
  assert.equal(
    r.ponyTexture('straightLeg', 'pistachio').source,
    replacement.source,
  );
  assert.equal(prints(), before + 1);
});

void test('one palette print serves the entire face sheet and gets released exactly once on restore', async (t) => {
  const { r, prepare, restore } = await trip(t, 2);
  await prepare('farm');
  const faces = EXPRESSIONS.map((key) => r.ponyTexture(key, 'pistachio'));
  const shared = faces[0]?.source;
  if (!shared) assert.fail('No shared face print');
  const release = t.mock.method(shared, 'destroy');
  for (const [i, picture] of faces.entries()) {
    assert.equal(picture.source, shared);
    const expression = EXPRESSIONS[i];
    if (!expression) assert.fail('Unexpected extra expression');
    assert.deepEqual(picture.frame, r.textures[expression]?.frame);
  }
  restore();
  assert.equal(release.mock.callCount(), 1);
  assert.equal(r.paletteTextures.size, 0);
  assert.ok(faces.every((picture) => picture.destroyed));
  await prepare('farm');
  assert.notEqual(r.ponyTexture('wailFace', 'pistachio').source, shared);
});

void test('an interrupted leg print leaves both original atlas frames usable on retry', async (t) => {
  const { r } = await trip(t, 1);
  const attempts: GenerateTextureOptions[] = [];
  const failed = t.mock.method(
    r.app.renderer,
    'generateTexture',
    (settings: GenerateTextureOptions) => {
      attempts.push(settings);
      throw new Error('Out of memory');
    },
  );
  assert.throws(
    () => r.ponyTexture('straightLeg', 'midnight'),
    /Out of memory/,
  );
  assert.equal(r.paletteTextures.size, 0);
  assert.equal(attempts[0]?.target.destroyed, true);
  failed.mock.restore();
  const pair = ['straightLeg', 'bentLeg'].map((name) => {
    assert.equal(r.ponyTexture(name, 'buttercup').source.destroyed, false);
    return r.ponyTexture(name, 'midnight');
  });
  assert.equal(pair[0]?.source, pair[1]?.source);
  assert.equal(r.paletteTextures.size, 4);
});

void test('a long tour bounds the ground cache while preserving the current view, retries and original print density', async (t) => {
  const { r, prepare, restore, adapt, fail } = await trip(t, 2);
  const cache = r.terrainTextures;
  const held = (world: WorldId) => {
    const strip = cache.get(world);
    if (!strip) assert.fail('Missing ground ' + world);
    return strip;
  };
  await prepare('farm');
  r.lastWorld = 'farm';
  const visible = held('farm');
  await prepare('moon');
  const moon = held('moon');
  const source = moon.source;
  await prepare('office');
  const recent = held('office');
  fail(true);
  await assert.rejects(prepare('opera'), /Out of memory/);
  assert.equal(cache.get('opera'), undefined);
  assert.equal(cache.get('moon'), moon);
  fail(false);
  await prepare('opera');
  assert.equal(cache.size, 3);
  assert.equal(cache.get('farm'), visible);
  assert.equal(visible.destroyed, false);
  assert.equal(cache.get('office'), recent);
  assert.equal(cache.has('moon'), false);
  assert.equal(moon.destroyed, true);
  assert.equal(source.destroyed, true);
  adapt();
  await prepare('reef');
  assert.equal(held('reef').source.resolution, 1);
  await prepare('moon');
  assert.equal(held('moon').source.resolution, 2);
  assert.equal(cache.get('farm'), visible);
  assert.equal(visible.destroyed, false);
  restore();
  assert.equal(cache.size, 0);
  await prepare('moon');
  assert.equal(held('moon').source.resolution, 2);
  await prepare('farm');
  assert.equal(held('farm').source.resolution, 2);
  await prepare('reef');
  assert.equal(held('reef').source.resolution, 1);
});

void test('all twelve standard density strips fit without reprinting a revisit', async (t) => {
  const { r, prepare } = await trip(t, 1);
  const { WORLDS } = await import('../lib/game/content');
  for (const { id } of WORLDS.slice(0, 12)) await prepare(id);
  const holdings = [...r.terrainTextures.entries()];
  assert.equal(holdings.length, 12);
  for (const [id, texture] of holdings) {
    await prepare(id);
    assert.equal(r.terrainTextures.get(id), texture);
  }
});

void test('twenty-four venues share twelve standard prints without evicting the displayed strip', async (t) => {
  const { r, prepare } = await trip(t, 1);
  const { WORLDS } = await import('../lib/game/content');
  await prepare('farm');
  r.lastWorld = 'farm';
  const pinned = r.terrainTextures.get('farm');
  if (!pinned) assert.fail('Missing initial strip');
  for (const { id } of WORLDS.slice(1)) {
    await prepare(id);
    assert.ok(r.terrainTextures.size <= 12);
    assert.equal(r.terrainTextures.get('farm'), pinned);
    assert.ok(r.terrainTextures.has(id));
  }
  assert.equal(r.terrainTextures.size, 12);
  assert.equal(r.terrainTextures.has('candy'), false);
  await prepare('candy');
  assert.equal(r.terrainTextures.size, 12);
  assert.equal(r.terrainTextures.get('candy')?.source.resolution, 1);
  assert.equal(pinned.destroyed, false);
});
