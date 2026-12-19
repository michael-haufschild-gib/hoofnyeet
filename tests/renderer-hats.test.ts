import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { TextureSource } from 'pixi.js';
import { HATS, type Hat } from '../lib/game/catalogue/cosmetics';
import { createGame } from '../lib/game/game-state';
import { applyPreference } from '../lib/game/session/session-preferences';
import { theatre } from './renderer-theatre';

async function wardrobe(t: TestContext) {
  const stage = theatre(t);
  const { r } = stage;
  t.after(() => r.dispose());
  await r.load();
  const uploads: TextureSource[] = [];
  t.mock.method(
    r.app.renderer.prepare,
    'upload',
    async (batch: TextureSource[]) => {
      uploads.push(...batch);
    },
  );
  return { ...stage, uploads };
}

void test('reselecting an evicted hat shares one upload and reuses the glint until context restoration', async (t) => {
  const { r, files, uploads, generated, restore } = await wardrobe(t);
  const before = generated.length;
  await r.prepareHat('disco');
  const skull = r.textures['disco-skull'];
  if (!skull) assert.fail('Missing disco skull');
  const decoded = files.releases.read;
  assert.equal(r.hatReady('disco'), true);
  skull.source.unload();
  const readyAfterUnload = r.hatReady('disco');
  await Promise.all([r.prepareHat('disco'), r.prepareHat('disco')]);
  await r.prepareHat('disco');
  assert.deepEqual(
    {
      readyAfterUnload,
      queued: uploads.length,
      probes: generated.length - before,
    },
    { readyAfterUnload: false, queued: 2, probes: 1 },
  );
  assert.equal(uploads[1], skull.source);
  assert.equal(r.hatReady('disco'), true);
  restore();
  assert.equal(r.hatReady('disco'), false);
  const restored = generated.length;
  await r.prepareHat('disco');
  assert.equal(uploads.length, 3);
  assert.equal(uploads[2], skull.source);
  assert.equal(generated.length - restored, 1);
  assert.equal(r.hatReady('disco'), true);
  assert.equal(files.releases.read, decoded);
});

function frame(hat: Hat) {
  const state = createGame();
  state.contentVersion = 8;
  state.outfit = { hat, ponyId: 'buttercup' };
  return state;
}

void test('Moon and the space hat share a dome without waking the glint or uploading it on other courses', async (t) => {
  const { r, uploads, generated, restore } = await wardrobe(t);
  const art = 'astronaut-helmet';
  const texture = () => r.textures[art];
  await r.prepareLevel('farm', 'buttercup');
  assert.equal(texture(), undefined);
  assert.equal(r.hatReady('space'), false);
  await r.prepareLevel('moon', 'buttercup');
  const dome = texture();
  if (!dome) assert.fail('Moon sheep has no dome');
  const { source } = dome;
  assert.equal(uploads.filter((u) => u === source).length, 1);
  assert.equal(r.hatReady('space'), true);
  source.unload();
  uploads.length = 0;
  await r.prepareLevel('office', 'buttercup');
  assert.equal(uploads.includes(source), false);
  assert.equal(r.hatReady('space'), false);
  const before = generated.length;
  await Promise.all([
    r.prepareHat('space'),
    r.prepareOutfits([frame('space')]),
  ]);
  assert.equal(uploads.filter((u) => u === source).length, 1);
  assert.equal(generated.length, before);
  assert.equal(r.hatReady('space'), true);
  restore();
  assert.equal(r.hatReady('space'), false);
  r.hat = 'space';
  await r.prepareLevel('farm', 'buttercup');
  assert.equal(uploads.filter((u) => u === source).length, 2);
  assert.equal(texture(), dome);
  assert.equal(r.hatReady('space'), true);
});

void test('a helmet course leaves all evicted extras idle and a mixed film uploads only its outfits once', async (t) => {
  const { r, uploads } = await wardrobe(t);
  const extras = new Map<TextureSource, Hat>();
  for (const { id, art, extra } of HATS) {
    if (!extra) continue;
    await r.prepareHat(id);
    const picture = r.textures[art];
    if (!picture) assert.fail('Missing hat ' + art);
    extras.set(picture.source, id);
    picture.source.unload();
  }
  uploads.length = 0;
  const queued = () =>
    uploads.flatMap((source) => extras.get(source) ?? []).sort();
  await r.prepareLevel('farm', 'buttercup');
  const helmet = queued();
  uploads.length = 0;
  r.hat = 'disco';
  await Promise.all([
    r.prepareLevel('farm', 'buttercup'),
    r.prepareOutfits([
      frame('disco'),
      frame('brain'),
      frame('party'),
      frame('brain'),
    ]),
  ]);
  assert.deepEqual(
    { helmet, film: queued() },
    { helmet: [], film: ['brain', 'disco'] },
  );
  assert.equal(r.hatReady('brain'), true);
  assert.equal(r.hatReady('disco'), true);
  assert.equal(r.hatReady('sausage'), false);
  uploads.length = 0;
  r.hat = 'sausage';
  await r.prepareLevel('farm', 'buttercup');
  assert.deepEqual(queued(), ['sausage']);
  assert.equal(r.hatReady('sausage'), true);
});

void test('a failed reupload keeps the old outfit equipped until retry and a newer choice wins', async (t) => {
  const { r, session, uploads } = await wardrobe(t);
  session.save.hats.push('disco', 'crown');
  await r.prepareHat('disco');
  const skull = r.textures['disco-skull'];
  if (!skull) assert.fail('Missing disco skull');
  skull.source.unload();
  t.mock.method(
    r.app.renderer.prepare,
    'upload',
    async () => {
      throw new Error('Upload interrupted');
    },
    { times: 1 },
  );
  applyPreference(session, 'hat', 'disco');
  assert.equal(session.save.hat, 'helmet');
  await nextTurn();
  assert.equal(session.save.hat, 'helmet');
  assert.equal(r.hatReady('disco'), false);
  assert.match(session.wardrobe?.error ?? '', /could not load/i);
  applyPreference(session, 'hat', 'disco');
  await nextTurn();
  assert.equal(session.save.hat, 'disco');
  assert.equal(session.wardrobe, null);
  assert.equal(uploads.length, 2);
  skull.source.unload();
  applyPreference(session, 'hat', 'disco');
  applyPreference(session, 'hat', 'crown');
  await nextTurn();
  assert.equal(uploads.length, 3);
  assert.equal(session.save.hat, 'crown');
  assert.equal(r.hat, 'crown');
});

void test('an interrupted glint retries without requeuing its resident image', async (t) => {
  const { r, uploads } = await wardrobe(t);
  t.mock.method(
    r.app.renderer,
    'generateTexture',
    () => {
      throw new Error('Glint interrupted');
    },
    { times: 1 },
  );
  await assert.rejects(r.prepareHat('brain'), /Glint interrupted/);
  assert.equal(r.hatReady('brain'), false);
  await r.prepareHat('brain');
  assert.equal(r.hatReady('brain'), true);
  assert.equal(uploads.length, 1);
});

void test('restoring graphics during a hat upload discards old work and prepares the new context once', async (t) => {
  const { r, uploads, generated, restore } = await wardrobe(t);
  const started = Promise.withResolvers<void>();
  const blocked = Promise.withResolvers<void>();
  t.mock.method(
    r.app.renderer.prepare,
    'upload',
    () => {
      started.resolve();
      return blocked.promise;
    },
    { times: 1 },
  );
  const first = r.prepareHat('disco');
  await Promise.race([started.promise, first]);
  const interrupted = assert.rejects(first, /interrupted/i);
  restore();
  const before = generated.length;
  try {
    await Promise.all([interrupted, r.prepareHat('disco')]);
  } finally {
    blocked.resolve();
  }
  await nextTurn();
  await r.prepareHat('disco');
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0], r.textures['disco-skull']?.source);
  assert.equal(generated.length - before, 1);
  assert.equal(r.hatReady('disco'), true);
});

void test('unknown vintage headwear never requests artwork or blocks later recorded outfits', async (t) => {
  const { r, uploads, files } = await wardrobe(t);
  const decoded = files.releases.read;
  const old = frame('helmet');
  Object.assign(old, { outfit: { hat: 'retired', ponyId: 'buttercup' } });
  r.hat = old.outfit?.hat ?? 'helmet';
  await r.loadHat(r.hat);
  await r.prepareOutfits([old, frame('party'), frame('brain')]);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0], r.textures['brain-bonnet']?.source);
  assert.equal(files.releases.read - decoded, 1);
});
