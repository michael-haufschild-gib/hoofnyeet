import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { loadTextures, Texture, TextureSource } from 'pixi.js';
import { PALETTED_PARTS } from '../lib/game/renderer/textures';
import { GameRenderer } from '../lib/game/renderer';
import metrics from '../lib/game/art-metrics.json';
import crew from '../lib/game/art/crew-frames.json';
import cargo from '../lib/game/art/cargo-frames.json';

function arena() {
  // Node has no browser Worker. Exercise Pixi's supported main-thread path.
  if (loadTextures.config) loadTextures.config.preferWorkers = false;
  Object.assign(globalThis, {
    document: {
      hidden: false,
      createElement: () =>
        Object.assign(new EventTarget(), {
          getBoundingClientRect: () => ({ width: 600, height: 360 }),
        }),
      baseURI: 'https://game.invalid/',
      fonts: { load: async () => [] },
    },
  });
  return new GameRenderer(document.createElement('canvas'), 1);
}

function bitmap() {
  let releases = 0;
  return {
    width: 44,
    height: 47,
    close: () => releases++,
    releases: () => releases,
  };
}

void test('a stalled WebGL start can time out without competing for the same canvas', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const init = Promise.withResolvers<void>();
  const renderer = arena();
  const stage = t.mock.method(renderer.app, 'init', () => init.promise);
  const destroy = t.mock.method(renderer.app, 'destroy', () => {});
  const first = renderer.load().then(
    () => 'ready',
    (e: Error) => e.message,
  );
  t.mock.timers.tick(20_000);
  const verdict = await Promise.race([first, nextTurn('hanging')]);
  const retry = renderer.load();
  renderer.dispose();
  init.resolve();
  await Promise.allSettled([first, retry]);
  assert.match(verdict, /timed out/i);
  assert.equal(stage.mock.callCount(), 1);
  assert.equal(destroy.mock.callCount(), 1);
  assert.equal(renderer.ready, false);
});

void test('concurrent wardrobe and course uploads share one blocked hat and retry the failure', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const upload = Promise.withResolvers<void>();
  const renderer = arena();
  renderer.textures['disco-skull'] = Texture.WHITE;
  let calls = 0;
  Object.assign(renderer.app, {
    renderer: {
      prepare: {
        upload() {
          ++calls;
          return upload.promise;
        },
      },
    },
  });
  const both = Promise.allSettled([
    renderer.prepareHat('disco'),
    renderer.prepareHat('disco'),
  ]);
  await nextTurn();
  t.mock.timers.tick(20_000);
  const outcome = await Promise.race([both, nextTurn(null)]);
  const firstCalls = calls;
  const again = renderer.prepareHat('disco');
  await nextTurn();
  upload.reject(new Error('Queue interrupted'));
  await assert.rejects(again, /Queue interrupted/);
  await both;
  assert.deepEqual(
    outcome?.map((result) => result.status),
    ['rejected', 'rejected'],
  );
  assert.equal(firstCalls, 1);
  assert.equal(calls, 2);
  assert.equal(renderer.hatReady('disco'), false);
});

void test('a rejected, incomplete or redirected sprite manifest cannot start loading artwork', async (t) => {
  const renderer = arena();
  Object.assign(renderer.app, {
    renderer: { resize: () => {}, screen: { width: 600, height: 360 } },
  });
  const stage = t.mock.method(renderer.app, 'init', async () => {});
  Object.assign(globalThis, { createImageBitmap: async () => bitmap() });
  const files: Record<string, string> = {};
  for (const key of Object.keys(metrics)) {
    if (!(key in crew || key in cargo))
      files[key] = '/art/sprites/' + key + '.webp';
  }
  const responses = [
    Response.json(files, { status: 503 }),
    Response.json({ ...files, head: 'https://game.invalid/bogus.webp' }),
    Response.json({ ...files, tnt: undefined }),
  ];
  const requests = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = responses.shift();
    if (url !== '/art/sprites.json' || !response)
      throw new Error('Unexpected artwork request');
    return response;
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(renderer.load(), /Sprite list/i);
  assert.equal(renderer.ready, false);
  assert.equal(renderer.groundBase.context.instructions.length, 1);
  assert.equal(requests.mock.callCount(), 3);
  assert.equal(stage.mock.callCount(), 1);
  assert.equal(renderer.app.stage.children.length, 2);
});

void test('disposing an export leaves shared textures available for live play until the final owner exits', async (t) => {
  const live = arena();
  const exportScene = arena();
  const pixels = bitmap();
  Object.assign(globalThis, { createImageBitmap: async () => pixels });
  const network = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('image'),
  );
  await Promise.all([live.loadHat('brain'), exportScene.loadHat('brain')]);
  const hat = live.textures['brain-bonnet'];
  if (!hat) assert.fail('Hat missing after the wardrobe request');
  assert.equal(network.mock.callCount(), 1);
  assert.equal(hat, exportScene.textures['brain-bonnet']);
  assert.equal(hat.source.alphaMode, 'premultiply-alpha-on-upload');
  assert.equal(hat.width, 44);
  assert.equal(hat.height, 47);
  assert.equal(hat.source.scaleMode, 'linear');
  assert.match(hat.label ?? '', /brain-bonnet\.webp$/);
  exportScene.dispose();
  assert.equal(hat.destroyed, false);
  hat.source.unload();
  assert.equal(hat.source.resource, pixels);
  assert.equal(pixels.releases(), 0);
  live.dispose();
  live.dispose();
  assert.equal(hat.destroyed, true);
  assert.equal(pixels.releases(), 1);
});

void test('concurrent drawings stay alive while their set advances, then a stalled sheet times out', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const renderer = arena();
  t.after(() => renderer.dispose());
  const body = Promise.withResolvers<Response>();
  const coat = Promise.withResolvers<Response>();
  const hung = Promise.withResolvers<Response>();
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, 'fetch', (path: string, options: RequestInit) => {
    if (options.signal) signals.push(options.signal);
    if (path === '/torso') return body.promise;
    return path === '/coat' ? coat.promise : hung.promise;
  });
  Object.assign(globalThis, { createImageBitmap: async () => bitmap() });
  const art = renderer.artwork;
  const first = art.load('/torso');
  const second = art.load('/coat');
  const stalled = assert.rejects(art.load('/stall'), /timed out/);
  t.mock.timers.tick(12_000);
  body.resolve(new Response('pixels'));
  await first;
  t.mock.timers.tick(12_000);
  coat.resolve(new Response('colour'));
  await second;
  t.mock.timers.tick(19_999);
  assert.equal(signals.length, 3);
  assert.ok(signals.every((s) => !s.aborted));
  t.mock.timers.tick(1);
  await stalled;
  assert.deepEqual(
    signals.map((s) => s.aborted),
    [false, false, true],
  );
});

void test('a late native image decoder cannot displace a retry or leak its bitmap', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const renderer = arena();
  const stale = bitmap();
  const fresh = bitmap();
  const decode = Promise.withResolvers<ReturnType<typeof bitmap>>();
  let decodes = 0;
  Object.assign(globalThis, {
    createImageBitmap: () =>
      ++decodes === 1 ? decode.promise : Promise.resolve(fresh),
  });
  const network = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('image'),
  );
  const loading = renderer.loadHat('sausage');
  const expired = loading.then(
    () => 'loaded',
    (e: Error) => e.message,
  );
  await nextTurn();
  t.mock.timers.tick(20_000);
  const outcome = await Promise.race([expired, nextTurn('pending')]);
  if (outcome === 'pending') decode.resolve(stale);
  assert.match(outcome, /timed out/);
  await renderer.loadHat('sausage');
  decode.resolve(stale);
  await nextTurn();
  assert.equal(network.mock.callCount(), 2);
  assert.equal(renderer.textures['sausage-crown']?.source.resource, fresh);
  assert.equal(stale.releases(), 1);
  assert.equal(fresh.releases(), 0);
  renderer.dispose();
  assert.equal(fresh.releases(), 1);
});

void test('an abandoned export cannot cancel a shared download still needed on screen', async (t) => {
  const first = arena();
  const second = arena();
  const signals: (AbortSignal | undefined)[] = [];
  const image = Promise.withResolvers<Response>();
  t.mock.method(
    globalThis,
    'fetch',
    (_url: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal ?? undefined);
      return image.promise;
    },
  );
  const abandoned = first.loadAbility('dynamite');
  const watched = second.loadAbility('dynamite');
  const settled = Promise.allSettled([abandoned, watched]);
  await nextTurn();
  first.dispose();
  const shared = signals[0]?.aborted;
  second.dispose();
  image.reject(new Error('Stream interrupted'));
  const both = await settled;
  assert.equal(shared, false);
  assert.equal(signals[0]?.aborted, true);
  assert.equal(signals.length, 1);
  assert.deepEqual(
    both.map((result) => result.status),
    ['rejected', 'rejected'],
  );
  assert.equal(first.textures['nuclear-cloud'], undefined);
  assert.equal(second.textures['nuclear-cloud'], undefined);
});

void test('a late WebGL success waits for an explicit retry before loading the arena', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const renderer = arena();
  const stage = Promise.withResolvers<void>();
  const native = t.mock.method(renderer.app, 'init', () => stage.promise);
  Object.assign(renderer.app, { renderer: { resize: () => {} } });
  const files = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('Offline', { status: 503 }),
  );
  const delayed = renderer.load();
  t.mock.timers.tick(20_000);
  await assert.rejects(delayed, /timed out/);
  stage.resolve();
  await nextTurn();
  assert.equal(renderer.app.stage.children.length, 2);
  assert.equal(files.mock.callCount(), 0);
  await assert.rejects(renderer.load(), /Sprite list/);
  assert.equal(files.mock.callCount(), 1);
  assert.equal(native.mock.callCount(), 1);
  assert.equal(renderer.ready, false);
});

void test('restarting a course reuses resident sources and uploads an evicted atlas exactly once', async () => {
  const renderer = arena();
  const source = new TextureSource({ width: 256, height: 256 });
  const sheet = new Texture({ source });
  const copy = new Texture({ source });
  const batches: number[] = [];
  Object.assign(renderer.app, {
    renderer: {
      prepare: {
        upload: async (textures: unknown[]) => {
          batches.push(textures.length);
        },
      },
    },
  });
  const pipeline = { prepare: () => {} };
  Object.assign(renderer, {
    impactEffects: pipeline,
    perkEffects: pipeline,
    carnageEffects: pipeline,
    combinationShow: pipeline,
    atmosphere: pipeline,
  });
  renderer.backgrounds.set('farm', sheet);
  renderer.terrainTextures.set('farm', sheet);
  for (const key of [
    ...PALETTED_PARTS,
    'camera',
    'stomp-farm',
    'offcut-farm',
    'special-farm-0',
    'special-air-0',
    'special-ground-0',
    'farmRail',
    'cowFan',
  ])
    renderer.textures[key] = copy;
  const start = () => renderer.prepareLevel('farm', 'buttercup');
  await Promise.all([start(), start()]);
  await start();
  assert.deepEqual(batches, [1]);
  source.unload();
  await start();
  assert.deepEqual(batches, [1, 1]);
  assert.equal(source.destroyed, false);
  renderer.dispose();
  copy.destroy(false);
  sheet.destroy(true);
});
