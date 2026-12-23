import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { Texture } from 'pixi.js';
import { courseCast, shoe } from '../lib/game/renderer/visitors';
import { ArenaArtwork } from '../lib/game/renderer/asset-loading';
import { theatre } from './renderer-theatre';
import { WORLDS, worldById, type WorldId } from '../lib/game/content';
import { ownBoots } from './support/boots';
import { welcomeArt } from './support/welcome';

const route = ['gut', 'crypt', 'opera', 'jurassic', 'clock'] as const;
const reef = '/arcade/kit-reef.webp';
const boot = shoe('reef');

async function show(t: TestContext) {
  const { r, files, restore } = theatre(t);
  t.after(() => r.dispose());
  const get = globalThis.fetch;
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    requests.push(path);
    return path === reef ? new Response(path) : get(path);
  });
  await r.load();
  const play = (id: WorldId) => r.prepareLevel(id, 'buttercup');
  async function leave() {
    for (const id of route) await play(id);
  }
  function picture(key: string) {
    const image = r.textures[key];
    if (!image) assert.fail('Missing actor ' + key);
    return image;
  }
  // A sheet with a smaller AVIF may arrive in either format, but only once.
  const downloads = (path: string) =>
    requests.filter((p) => path === p.replace(/avif$/, 'webp')).length;
  return { r, play, picture, leave, downloads, restore, files };
}

void test('each stop books only its own rail and visiting fans before play, even on a legacy route', async (t) => {
  const { r, play, picture, downloads } = await show(t);
  const booked: Record<WorldId, string[]> = {
    farm: ['cow'],
    candy: ['gummy', 'cow'],
    carnival: ['seal', 'gummy'],
    office: ['clerk'],
    moon: ['mouse', 'cow'],
    afterlife: ['guard'],
    reef: ['seal', 'guard'],
    feast: ['gummy'],
    jurassic: ['cow'],
    opera: ['clerk'],
    gut: ['gummy'],
    clock: ['mouse'],
    glue: ['cow', 'seal'],
    chapel: [],
    vault: ['clerk'],
    radio: ['seal', 'gummy'],
    hatchery: ['mouse'],
    uranus: [],
    morgue: ['guard'],
    flume: ['seal'],
    aviary: [],
    crypt: [],
    noon: ['cow'],
    nebula: ['mouse'],
  };
  const expected = new Set<string>();
  const crowd = () =>
    Object.keys(r.textures).filter((key) => /(?:Fan|Rail)$/.test(key));
  assert.deepEqual(crowd(), [], 'wardrobe');
  await r.loadWorld('farm', 'preview');
  assert.deepEqual(crowd(), [], 'backdrop preview');
  for (const { id } of WORLDS) {
    await play(id);
    expected.add(id + 'Rail');
    assert.equal(downloads('/arcade/rail-' + id + '.webp'), 1, id);
    for (const name of booked[id]) {
      expected.add(name + 'Fan');
      assert.equal(downloads('/arcade/fan-' + name + '.webp'), 1, name);
    }
    assert.deepEqual(new Set(crowd()), expected, id);
    const active = new Set(courseCast(r, id, 'spring'));
    assert.deepEqual(
      crowd()
        .filter((key) => active.has(picture(key)))
        .sort(),
      [id + 'Rail', ...booked[id].map((name) => name + 'Fan')].sort(),
      id,
    );
  }
});

function watch(t: TestContext, texture: Texture) {
  const pixels: ImageBitmap = texture.source.resource;
  const release = t.mock.method(pixels, 'close');
  return { pixels, closed: () => release.mock.callCount() };
}

void test('distant rails, boots, props and six-cell casts shed their pixels and restore the same rig once', async (t) => {
  const { r, play, picture, leave, downloads, restore, files } = await show(t);
  await play('candy');
  await play('reef');
  const keys = [
    'candyRail',
    ...ownBoots('candy', 'reef'),
    'offcut-candy',
    'special-candy-0',
    'organ-cart',
    'reefRail',
    'offcut-reef',
    'special-reef-0',
    ...welcomeArt('candy'),
    ...welcomeArt('reef'),
    'lobster',
    'siren',
  ];
  assert.equal(picture('offcut-reef').source, picture('joint-reef').source);
  const actors = keys.map(picture);
  const local = actors.slice(0, -1).map((image) => watch(t, image));
  const fan = watch(t, picture('sealFan'));
  const common = ['special-air-0', 'special-ground-0'].map((key) =>
    watch(t, picture(key)),
  );
  const rig = r.sideshow.getChildByLabel('reef');
  assert.equal(rig?.label, 'reef');
  await leave();
  for (const actor of actors) {
    assert.equal(actor.destroyed, false);
    assert.equal(actor.source.resource, null, actor.label);
  }
  assert.equal(fan.closed(), 0);
  for (const shared of common) assert.equal(shared.closed(), 0);
  assert.notEqual(picture('reefRail').source, picture('clockRail').source);
  restore();
  const before = files.releases.read;
  await Promise.all([play('reef'), play('reef')]);
  assert.equal(r.sideshow.getChildByLabel('reef'), rig);
  await play('candy');
  // Each local source plus the two backgrounds needs a fresh decode.
  assert.equal(files.releases.read, before + local.length + 2);
  for (const path of [
    reef,
    boot,
    '/arcade/offcut-reef.webp',
    '/arcade/offcut-candy.webp',
    '/arcade/special-reef.webp',
    '/arcade/special-candy.webp',
    '/arcade/special-air.webp',
    '/arcade/special-ground.webp',
    '/art/carnage/organ-cart.webp',
    '/arcade/rail-reef.webp',
    '/arcade/rail-candy.webp',
    '/arcade/fan-seal.webp',
  ])
    assert.equal(downloads(path), 1, path);
  for (const [index, key] of keys.entries()) {
    const actor = picture(key);
    assert.equal(actor, actors[index]);
    assert.equal(actor.source.resource?.width, 2048);
  }
  r.dispose();
  for (const actor of [...local, ...common]) assert.equal(actor.closed(), 1);
  assert.equal(fan.closed(), 1);
  assert.equal(files.releases.read, files.releases.closed);
});

void test('a live return reclaims an archived cast even while another renderer owns its pixels', async (t) => {
  const { r, play, leave, picture, downloads } = await show(t);
  const peer = new ArenaArtwork();
  t.after(() => peer.dispose());
  await play('reef');
  const cast = picture('lobster');
  const first = watch(t, cast);
  const other = await peer.load(reef);
  assert.equal(cast.source, other.source);
  await leave();
  assert.equal(first.closed(), 0);
  assert.equal(picture('offcut-reef').source.resource, null);
  await play('reef');
  peer.dispose();
  assert.equal(first.closed(), 0);
  assert.equal(cast.source.resource, first.pixels);
  await leave();
  assert.equal(first.closed(), 1);
  assert.equal(downloads(reef), 1);
  r.dispose();
  assert.equal(first.closed(), 1);
});

void test('a deferred local upload protects its venue and a failed local decode retries the same bytes', async (t) => {
  const { r, play, leave, picture, downloads } = await show(t);
  await r.loadWorld('reef');
  const actor = picture('lobster');
  const first = watch(t, actor);
  const gate = Promise.withResolvers<void>();
  const work = r.uploads.warm({ upload: () => gate.promise }, [actor]);
  await leave();
  const retained = r.backgrounds.has('reef');
  const closed = first.closed();
  gate.resolve();
  await work;
  assert.equal(closed, 0);
  assert.equal(retained, true);
  await play('clock');
  assert.equal(first.closed(), 1);
  const decode = globalThis.createImageBitmap;
  let fail = true;
  t.mock.method(globalThis, 'createImageBitmap', async (blob: Blob) => {
    if (fail && (await blob.text()) === reef) {
      fail = false;
      throw new Error('Venue interrupted');
    }
    return decode(blob);
  });
  await assert.rejects(play('reef'), /Venue interrupted/);
  await play('reef');
  assert.equal(picture('lobster'), actor);
  assert.equal(actor.source.resource?.width, 2048);
  assert.equal(downloads(reef), 1);
});

void test('a losing course request cannot strand its late cast when the backdrop fails', async (t) => {
  const { r, play, picture, downloads } = await show(t);
  const release = Promise.withResolvers<void>();
  const arrived = Promise.withResolvers<Texture>();
  const load = r.artwork.load.bind(r.artwork);
  let fail = true;
  t.mock.method(r.artwork, 'load', async (path: string) => {
    if (path === worldById('reef').art && fail) {
      fail = false;
      throw new Error('No seabed');
    }
    if (path !== reef) return load(path);
    await release.promise;
    const sheet = await load(path);
    arrived.resolve(sheet);
    return sheet;
  });
  await assert.rejects(play('reef'), /No seabed/);
  release.resolve();
  const sheet = await arrived.promise;
  await nextTurn();
  assert.equal(sheet.source.resource, null);
  assert.equal(picture('stomp-reef').source.resource, null);
  await play('reef');
  const returned = picture('siren').source;
  assert.equal(returned.resource?.width, 2048);
  assert.equal(returned, sheet.source);
  assert.equal(downloads(reef), 1);
  assert.equal(downloads(boot), 1);
});

void test('displayed and recently decoded world pieces outlive quick hops and a cancelled launch', async (t) => {
  const { r, play, leave, picture } = await show(t);
  await play('reef');
  const rail = picture('reefRail');
  const guest = watch(t, picture('lobster'));
  const boots = ownBoots('reef').map((key) => watch(t, picture(key)));
  r.lastWorld = 'reef';
  const abort = new AbortController();
  const blocked = Promise.withResolvers<void>();
  t.mock.method(r, 'prepareHat', () => blocked.promise, { times: 1 });
  const next = r.prepareLevel(
    'candy',
    'buttercup',
    undefined,
    'spring',
    abort.signal,
  );
  abort.abort();
  await leave();
  assert.equal(guest.closed(), 0);
  for (const own of boots) assert.equal(own.closed(), 0);
  const candy = watch(t, picture('organ-cart'));
  blocked.resolve();
  await next;
  await play('opera');
  assert.equal(candy.closed(), 0);
  r.lastWorld = 'opera';
  await leave();
  assert.equal(guest.closed(), 1);
  for (const own of boots) assert.equal(own.closed(), 1);
  assert.equal(candy.closed(), 1);
  assert.equal(rail.destroyed, false);
  for (const { id } of WORLDS)
    if (r.backgrounds.has(id))
      assert.equal(picture('stomp-' + id).source.resource?.width, 2048);
});

void test('a graphics reset protects native queue items until the old upload finally drains', async (t) => {
  const { r, play, leave, picture, restore } = await show(t);
  await r.loadWorld('reef');
  const actor = picture('siren');
  const pixels = watch(t, actor);
  const queue = [actor.source];
  Object.assign(r.app.renderer.prepare, { getQueue: () => [...queue] });
  const gate = Promise.withResolvers<void>();
  const uploading = r.uploads.warm({ upload: () => gate.promise }, [actor]);
  restore();
  await assert.rejects(uploading, /interrupted/);
  await leave();
  const closed = pixels.closed();
  queue.pop();
  gate.resolve();
  await nextTurn();
  assert.equal(closed, 0);
  await play('clock');
  assert.equal(pixels.closed(), 1);
  assert.equal(actor.source.resource, null);
});
