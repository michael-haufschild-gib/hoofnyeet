import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test, { type TestContext } from 'node:test';
import type { Texture } from 'pixi.js';
import { WORLDS, worldById, type WorldId } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { paintBackdrop } from '../lib/game/renderer/camera-stage';
import { ArenaArtwork } from '../lib/game/renderer/asset-loading';
import { theatre } from './renderer-theatre';
import { shoe } from '../lib/game/renderer/visitors';
import { ownBoots } from './support/boots';
import { welcomeArt } from './support/welcome';

const circuit = ['candy', 'office', 'jurassic', 'reef', 'feast'] as const;

async function gallery(t: TestContext) {
  const { r, restore, files } = theatre(t);
  t.after(() => r.dispose());
  const request = globalThis.fetch;
  const paths: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    paths.push(path);
    return request(path);
  });
  await r.load();
  function print(id: WorldId) {
    const texture = r.backgrounds.get(id);
    if (!texture) assert.fail('Missing print for ' + id);
    return texture;
  }
  const prepare = (id: WorldId) => r.prepareLevel(id, 'buttercup');
  // A backdrop with a smaller AVIF may arrive in either format, but only once.
  const requests = (id: WorldId) =>
    paths.filter((p) => p.replace(/avif$/, 'webp') === worldById(id).art)
      .length;
  return { r, prepare, print, requests, restore, releases: files.releases };
}

function watch(t: TestContext, texture: Texture) {
  const pixels: ImageBitmap = texture.source.resource;
  const closed = t.mock.method(pixels, 'close');
  return { pixels, count: () => closed.mock.callCount() };
}

void test('two full tours close distant bitmaps and reuse the same texture without another download', async (t) => {
  const { r, prepare, print, requests, releases, restore } = await gallery(t);
  const first = new Map<WorldId, Texture>();
  for (const { id } of WORLDS) {
    await prepare(id);
    first.set(id, print(id));
    r.lastWorld = id;
    r.bgSprites[0].texture = print(id);
  }
  assert.equal(r.backgrounds.size, 4);
  const archived = [...first].filter(([, sky]) => !sky.source.resource);
  assert.equal(archived.length, WORLDS.length - 4);
  // Each venue has one sky, one rail, one offcut, one SPECIAL and one prop
  // or cast sheet. Several venues may share a boot and the roadside guests.
  assert.ok(releases.closed >= 5 * archived.length);
  const shared = archived.flatMap(([id]) => ['stomp-' + id, ...welcomeArt(id)]);
  assert.ok(releases.closed <= 5 * archived.length + shared.length);
  for (const [id] of archived)
    for (const key of [`${id}Rail`, `offcut-${id}`, ...ownBoots(id)])
      assert.equal(r.textures[key]?.source.resource, null, key);
  restore();
  for (const { id } of WORLDS) {
    const before = releases.read;
    const shared = ['stomp-' + id, ...welcomeArt(id)];
    const absent = shared.filter((key) => !r.textures[key]?.source.resource);
    await Promise.all([prepare(id), prepare(id)]);
    assert.equal(print(id), first.get(id));
    assert.equal(requests(id), 1);
    assert.equal(
      releases.read,
      before + 5 + absent.length,
      'only one decode per sky, rail, shoe, offcut, SPECIAL, guest and local sheet for both launches',
    );
    assert.equal(r.backgrounds.size, 4);
    for (const key of shared)
      assert.equal(
        r.textures[key]?.source.resource === null,
        false,
        'a distant course never takes ' + key + ' with it',
      );
    r.lastWorld = id;
    r.bgSprites[0].texture = print(id);
  }
  const before = releases.read;
  await prepare(r.lastWorld);
  assert.equal(releases.read, before, 'an immediate replay keeps its pixels');
  r.dispose();
  assert.equal(releases.closed, releases.read);
});

void test('a shortened print keeps its original bitmap alive while another course loads', async (t) => {
  const { r, prepare, print } = await gallery(t);
  await prepare('farm');
  r.world.y = 350;
  const state = createGame();
  state.phase = 'runup';
  const paper = r.bgSprites[0];
  const art = print('farm');
  const displayed = watch(t, art);
  paintBackdrop(r, state, 0, false);
  const crop = paper.texture;
  assert.ok(crop.frame.height < art.frame.height);
  state.world = r.lastWorld = 'moon';
  for (const id of circuit) await prepare(id);
  paintBackdrop(r, state, 1, false);
  assert.equal(paper.texture, crop);
  assert.equal(print('farm'), art);
  assert.equal(displayed.count(), 0);
  await prepare('moon');
  paintBackdrop(r, state, 2, false);
  assert.equal(paper.texture.source, print('moon').source);
  assert.equal(crop.destroyed, true);
  assert.equal(art.destroyed, false);
  await prepare('farm');
  state.world = 'farm';
  paintBackdrop(r, state, 3, false);
  assert.equal(paper.texture.source, art.source);
  assert.equal(art.uvs.y2, 1);
});

void test('a clip keeps its old bitmap through a live tour and releases it when the export ends', async (t) => {
  const { r, prepare, print, requests } = await gallery(t);
  const clip = new ArenaArtwork();
  t.after(() => clip.dispose());
  await r.loadWorld('farm', 'preview');
  const displayed = watch(t, print('farm'));
  await prepare('moon');
  const moon = print('moon');
  const original = watch(t, moon);
  assert.equal(await clip.load(worldById('moon').art), moon);
  r.lastWorld = 'candy';
  for (const id of circuit) await prepare(id);
  assert.equal(r.backgrounds.has('moon'), false);
  assert.equal(original.count(), 0);
  assert.equal(displayed.count(), 0);
  assert.equal(r.bgSprites[0].texture, print('farm'));
  clip.dispose();
  assert.equal(original.count(), 1);
  await prepare('moon');
  assert.equal(print('moon'), moon);
  assert.notEqual(moon.source.resource, original.pixels);
  assert.equal(requests('moon'), 1);
  r.dispose();
  assert.equal(original.count(), 1);
  assert.equal(displayed.count(), 1);
});

void test('cancelling the only export decoding a distant print cannot poison an immediate live retry', async (t) => {
  const { r, print, requests } = await gallery(t);
  await r.loadWorld('moon');
  const sky = print('moon');
  for (const id of circuit) await r.loadWorld(id);
  assert.equal(r.backgrounds.has('moon'), false);
  const clip = new ArenaArtwork();
  t.after(() => clip.dispose());
  const blocked = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  const close = t.mock.fn();
  const decoder = globalThis.createImageBitmap;
  const calls: Blob[] = [];
  t.mock.method(globalThis, 'createImageBitmap', async (file: Blob) => {
    calls.push(file);
    if (calls.length > 1) return decoder(file);
    started.resolve();
    await blocked.promise;
    return { width: 2048, height: 2048, close };
  });
  const abandoned = clip.load(worldById('moon').art);
  await Promise.race([started.promise, abandoned]);
  clip.dispose();
  const retry = r.loadWorld('moon');
  blocked.resolve();
  await assert.rejects(abandoned, /interrupted|cancelled/i);
  await retry;
  await nextTurn();
  assert.equal(print('moon'), sky);
  assert.equal(requests('moon'), 1);
  assert.equal(calls.filter((encoded) => encoded === calls[0]).length, 2);
  assert.equal(
    calls.length,
    6 + ownBoots('moon').length + welcomeArt('moon').length,
    'two sky attempts, one rail, one offcut, one SPECIAL, one blender, its own boot and its guests',
  );
  assert.equal(close.mock.callCount(), 1);
});

void test('a slow wardrobe request retains the destination until all overlapping launches finish', async (t) => {
  const { r, prepare, print } = await gallery(t);
  await r.loadWorld('moon');
  const moon = watch(t, print('moon'));
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  const hats = [first, second];
  t.mock.method(r, 'prepareHat', async () => hats.shift()?.promise);
  const cancel = new AbortController();
  const abandoned = r.prepareLevel(
    'moon',
    'buttercup',
    undefined,
    'spring',
    cancel.signal,
  );
  const live = prepare('moon');
  cancel.abort();
  first.resolve();
  await abandoned;
  for (const id of circuit) await prepare(id);
  second.resolve();
  await live;
  assert.equal(print('moon').source.resource, moon.pixels);
  assert.equal(moon.count(), 0);
  for (const id of circuit) await prepare(id);
  assert.equal(moon.count(), 1);
});

void test('a failed local decode leaves no live claim on the next successful export', async (t) => {
  const { r, print, requests } = await gallery(t);
  await r.loadWorld('moon');
  const moon = print('moon');
  const source = moon.source;
  for (const id of circuit) await r.loadWorld(id);
  t.mock.method(
    globalThis,
    'createImageBitmap',
    async () => {
      throw new Error('Image decoder interrupted');
    },
    { times: 1 },
  );
  await assert.rejects(r.loadWorld('moon'), /decoder interrupted/);
  const clip = new ArenaArtwork();
  t.after(() => clip.dispose());
  const exported = await clip.load(worldById('moon').art);
  const borrowed = watch(t, exported);
  clip.dispose();
  assert.equal(borrowed.count(), 1);
  await r.loadWorld('moon');
  assert.equal(print('moon'), moon);
  assert.equal(moon.source, source);
  assert.notEqual(source.resource, borrowed.pixels);
  assert.equal(requests('moon'), 1);
});

void test('an abort between native decode and texture creation closes the unclaimed bitmap once', async (t) => {
  const { r } = await gallery(t);
  const path = worldById('moon').art;
  const stale = await createImageBitmap(new Blob());
  const closed = t.mock.method(stale, 'close');
  const started = Promise.withResolvers<void>();
  const native = Promise.withResolvers<ImageBitmap>();
  t.mock.method(
    globalThis,
    'createImageBitmap',
    () => {
      started.resolve();
      return native.promise;
    },
    { times: 1 },
  );
  const abandoned = r.artwork.load(path);
  await started.promise;
  native.resolve(stale);
  // Let the decoder return its bitmap before the loader can publish it.
  await Promise.resolve();
  r.artwork.releasePending(path);
  const retry = r.artwork.load(path);
  await assert.rejects(abandoned, /interrupted|cancelled/i);
  const current = await retry;
  assert.equal(closed.mock.callCount(), 1);
  assert.notEqual(current.source.resource, stale);
  assert.equal(await r.artwork.load(path), current);
});

void test('only an idle upload can release the bitmap of a dormant print', async (t) => {
  const { r, print } = await gallery(t);
  await r.loadWorld('moon');
  const moon = print('moon');
  const original = watch(t, moon);
  const blocked = Promise.withResolvers<void>();
  const batch = r.uploads.warm({ upload: () => blocked.promise }, [moon]);
  for (const id of circuit) await r.loadWorld(id);
  assert.equal(original.count(), 0);
  assert.equal(print('moon'), moon);
  blocked.resolve();
  await batch;
  await r.loadWorld('feast');
  assert.equal(original.count(), 1);
  assert.equal(r.backgrounds.has('moon'), false);
});

void test('a picture arriving after its boot fails still ages out and retries without downloading twice', async (t) => {
  const { r, print, requests } = await gallery(t);
  const load = r.artwork.load.bind(r.artwork);
  const blocked = Promise.withResolvers<void>();
  const arrived = Promise.withResolvers<Texture>();
  let interrupted = true;
  t.mock.method(r.artwork, 'load', async (path: string) => {
    if (interrupted && path === shoe('moon')) {
      interrupted = false;
      throw new Error('Missing boot');
    }
    if (path !== worldById('moon').art) return load(path);
    await blocked.promise;
    const sheet = await load(path);
    arrived.resolve(sheet);
    return sheet;
  });
  await assert.rejects(r.loadWorld('moon'), /Missing boot/);
  blocked.resolve();
  const sheet = await arrived.promise;
  const first = watch(t, sheet);
  for (const id of circuit) await r.loadWorld(id);
  assert.equal(first.count(), 1);
  await r.loadWorld('moon');
  assert.equal(print('moon'), sheet);
  assert.notEqual(sheet.source.resource, first.pixels);
  assert.equal(requests('moon'), 1);
});

void test('the native image fallback revokes its object URLs and detaches old preview pixels', async (t) => {
  const { r, print, requests } = await gallery(t);
  const original = {
    Image: globalThis.Image,
    createImageBitmap: globalThis.createImageBitmap,
  };
  t.after(() => {
    Object.assign(globalThis, original);
  });
  class NativeImage {
    width = 1536;
    height = 1024;
    src = '';
    async decode() {
      assert.match(this.src, /^blob:/);
    }
    removeAttribute(name: string) {
      assert.equal(name, 'src');
      this.src = '';
    }
  }
  Object.assign(globalThis, {
    Image: NativeImage,
    createImageBitmap: undefined,
  });
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  await r.loadWorld('moon', 'preview');
  const sheet = print('moon');
  const old: NativeImage = sheet.source.resource;
  for (const id of circuit) await r.loadWorld(id, 'preview');
  assert.equal(old.src, '');
  await r.loadWorld('moon', 'preview');
  const current: NativeImage = sheet.source.resource;
  assert.equal(r.bgSprites[0].texture, sheet);
  assert.notEqual(current, old);
  assert.match(current.src, /^blob:/);
  assert.equal(revoke.mock.callCount(), circuit.length + 2);
  assert.equal(requests('moon'), 1);
  r.dispose();
  assert.equal(current.src, '');
});
