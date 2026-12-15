import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  RenderTexture,
  type GenerateTextureOptions,
  type TextureSource,
} from 'pixi.js';
import { theatre } from './renderer-theatre';
import type { WorldId } from '../lib/game/content';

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
  t.mock.method(
    renderer,
    'generateTexture',
    (settings: GenerateTextureOptions) => {
      const strip = settings.frame?.width === 1024;
      if (strip && fail) throw new Error('Out of memory');
      return RenderTexture.create({
        width: strip ? 1024 : 16,
        height: strip ? 360 : 16,
        resolution: settings.resolution ?? scale,
      });
    },
  );
  const prepare = (world: WorldId) => r.prepareLevel(world, 'pistachio');
  return {
    r,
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

void test('the upload queue contains pictures, never the ground and recolours already printed by this context', async (t) => {
  const { r, prepare, uploads } = await trip(t, 2);
  await prepare('farm');
  if (!r.textures.head) assert.fail('Missing pony image');
  assert.ok(uploads.includes(r.textures.head.source));
  assert.equal(r.paletteTextures.size, 13);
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
  for (const { id } of WORLDS) await prepare(id);
  const holdings = [...r.terrainTextures.entries()];
  assert.equal(holdings.length, WORLDS.length);
  for (const [id, texture] of holdings) {
    await prepare(id);
    assert.equal(r.terrainTextures.get(id), texture);
  }
});
