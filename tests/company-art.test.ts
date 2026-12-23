import { CompanyArt } from '../lib/game/renderer/company-art';
import { createGame } from '../lib/game/simulation';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test, { type TestContext } from 'node:test';
import { stat } from 'node:fs/promises';
import { setImmediate as nextTurn } from 'node:timers/promises';
import sharp from 'sharp';
import { COMPANY } from '../lib/game/catalogue/encores/company';
import { theatre } from './renderer-theatre';
import { sheets } from '../lib/game/renderer/atlas';

const names = Object.keys(COMPANY);
const path = (name: string) => '/arcade/' + name + '.webp';
void test('the first course covers every role from a single small print', async () => {
  const keys = Object.values(COMPANY).flatMap((spec) =>
    Array.from<string>(spec.cells),
  );
  const frames = sheets.understudies;
  if (!frames) assert.fail('The performance needs stand-ins.');
  assert.deepEqual(Object.keys(frames).sort(), keys.sort());
  const filename = 'public' + path('understudies');
  const packed = (await stat(filename)).size;
  assert.ok(packed < 182 * 1024, 'cast preview ' + packed);
  const total = (
    await Promise.all(
      names.map(async (name) => (await stat('public' + path(name))).size),
    )
  ).reduce((a, b) => a + b, 0);
  assert.ok(total > packed * 8);
  const image = await sharp(filename)
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const used = new Set<string>();
  for (const [key, frame] of Object.entries(frames)) {
    const { left, top, width, height } = frame;
    const seam = left + '/' + top;
    assert.equal(used.has(seam), false, key);
    used.add(seam);
    let solid = 0;
    for (let i = 0; i < width; i++)
      for (let j = 0; j < height; j++) {
        const opacity =
          image.data[(top + j) * image.info.width + left + i] ?? 0;
        if (opacity > 127) solid++;
      }
    assert.ok(solid > width * height * 0.115, key);
  }
});
void test('a slow connection still plays every gag, shares pending art and retries only missing details', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const load = r.artwork.load.bind(r.artwork);
  const wait = Promise.withResolvers<void>();
  const paths: string[] = [];
  let inflight = 0,
    max = 0,
    launched = false;
  t.mock.method(r.artwork, 'load', async (url: string) => {
    if (!names.some((n) => path(n) === url)) return load(url);
    paths.push(url);
    if (!launched) return load(url);
    max = Math.max(max, ++inflight);
    await wait.promise;
    inflight--;
    if (
      url === path('streetlight') &&
      paths.filter((p) => p === url).length === 1
    )
      throw Error('lamp unavailable');
    return load(url);
  });
  await r.load();
  assert.deepEqual(paths, []);
  launched = true;
  const pilot = r.textures.captain,
    lamp = r.textures.smitten;
  if (!pilot || !lamp) assert.fail('Missing pilot or lamp');
  assert.equal(pilot.source, lamp.source);
  const live = r.prepareCompany(),
    clip = r.prepareCompany();
  assert.equal(r.textures.captain, pilot);
  assert.deepEqual(
    new Set(paths),
    new Set(['airsick', 'discotheque', 'giblets'].map(path)),
  );
  wait.resolve();
  const [retained, both] = await Promise.all([live, clip]);
  assert.deepEqual(
    retained.map((f) => f.sheet),
    ['streetlight'],
  );
  assert.equal(both, retained);
  assert.ok(max <= 3);
  assert.equal(paths.length, names.length);
  assert.deepEqual(new Set(paths), new Set(names.map(path)));
  assert.equal(r.textures.smitten, lamp);
  assert.notEqual(r.textures.captain?.source, pilot.source);
  assert.equal(r.textures.captain?.width, pilot.width);
  await r.prepareCompany();
  assert.notEqual(r.textures.smitten?.source, lamp.source);
  assert.deepEqual(paths.slice(names.length), [path('streetlight')]);
});
void test('a retired stage cannot publish a late replacement', async (t) => {
  const {
    r,
    files: { releases },
  } = theatre(t);
  await r.load();
  const original = r.textures.brainJar;
  if (!original) assert.fail('Missing original');
  const wait = Promise.withResolvers<void>();
  t.mock.method(r.uploads, 'warm', () => wait.promise);
  const work = r.prepareCompany();
  r.dispose();
  wait.resolve();
  await work;
  assert.equal(r.textures.brainJar, original);
  assert.equal(original.destroyed, true);
  assert.equal(releases.read, releases.closed);
});

async function holdArt(t: TestContext, stall?: string) {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const original = r.textures.captain;
  const wait = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  const read = t.mock.method(r.artwork, 'load', async (src: string) => {
    const image = await load(src);
    if (!stall || src === stall) await wait.promise;
    return image;
  });
  return { r, session, original, wait, read };
}

void test('pausing holds queued sheets before upload and resumes from the remaining cast', async (t) => {
  const { r, session, original, wait, read } = await holdArt(t);
  const upload = t.mock.method(r.uploads, 'warm', async () => {});
  r.streamCompany(true);
  const pending = r.prepareCompany();
  assert.equal(read.mock.callCount(), 3);
  session.screen = 'game';
  session.state.paused = true;
  session.publish();
  wait.resolve();
  await pending;
  assert.equal(read.mock.callCount(), 3);
  assert.equal(upload.mock.callCount(), 0);
  assert.equal(r.textures.captain, original);
  r.streamCompany(true);
  await r.prepareCompany();
  assert.equal(upload.mock.callCount(), names.length);
  assert.notEqual(r.textures.captain, original);
});

void test('navigation stops the sheet queue before pagehide and a cancelled departure can resume', async (t) => {
  const { r, files } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const original = r.textures.captain;
  const decodes = files.releases.read;
  const wait = Promise.withResolvers<void>();
  const read = t.mock.method(Response.prototype, 'blob', async () => {
    await wait.promise;
    return new Blob(['art']);
  });
  const tab = new EventTarget();
  Object.assign(r.canvas, { ownerDocument: { defaultView: tab } });
  const listeners = () => getEventListeners(tab, 'beforeunload').length;
  r.streamCompany(true);
  const first = r.prepareCompany();
  await nextTurn();
  assert.equal(read.mock.callCount(), 3);
  const leave = new Event('beforeunload', { cancelable: true });
  tab.dispatchEvent(leave);
  wait.resolve();
  await first;
  await nextTurn();
  assert.equal(leave.defaultPrevented, false);
  assert.equal(read.mock.callCount(), 3);
  assert.equal(files.releases.read, decodes);
  assert.equal(r.textures.captain, original);
  assert.equal(listeners(), 0);
  r.streamCompany(true);
  assert.equal(listeners(), 1);
  await r.prepareCompany();
  assert.equal(listeners(), 0);
  assert.notEqual(r.textures.captain, original);
});

void test('a cold film keeps a complete, frozen cast when one optional sheet stalls', async (t) => {
  const { r, original, wait } = await holdArt(t, path('airsick'));
  const stale = r.prepareCompany();
  const { createGame } = await import('../lib/game/game-state');
  const giveUp = setTimeout(() => wait.resolve(), 1300);
  try {
    await r.prepareOutfits([createGame()], 80);
    assert.equal(r.textures.captain, original);
    assert.notEqual(r.textures.chipper?.source, original?.source);
  } finally {
    clearTimeout(giveUp);
    wait.resolve();
  }
  await stale;
  assert.equal(r.textures.captain, original);
});

void test('a metered or 2G phone keeps the miniature cast until an explicit request for full detail', async (t) => {
  const { r, original, wait, read } = await holdArt(t);
  const tab = new EventTarget();
  Object.assign(r.canvas, { ownerDocument: { defaultView: tab } });
  for (const connection of [
    { saveData: true, effectiveType: '4g' },
    { effectiveType: 'slow-2g' },
    { effectiveType: '2g' },
  ]) {
    Object.assign(tab, { navigator: { connection } });
    r.streamCompany(true);
    r.streamCompany(true);
    await nextTurn();
    r.streamCompany(false);
    assert.equal(read.mock.callCount(), 0);
    assert.equal(r.textures.captain, original);
    assert.equal(getEventListeners(tab, 'beforeunload').length, 0);
  }
  wait.resolve();
  await r.prepareCompany();
  assert.equal(read.mock.callCount(), names.length);
  assert.notEqual(r.textures.captain, original);
});

void test('live drawing only requests full detail for the launch and the roles actually played', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const company = new CompanyArt();
  t.after(() => company.dispose());
  const preview = r.textures.captain;
  const load = r.artwork.load.bind(r.artwork);
  const calls: string[] = [];
  t.mock.method(r.artwork, 'load', (src: string) => {
    calls.push(src);
    return load(src);
  });
  const waitForDetails = async () => {
    for (let i = 0; i < 6; i++) await nextTurn();
  };
  company.stream(r, true);
  await waitForDetails();
  assert.deepEqual(
    calls.map((s) => s.split('/').pop()),
    ['airsick.webp', 'giblets.webp', 'riot.webp'],
  );
  assert.notEqual(r.textures.captain?.source, preview?.source);
  const first = r.textures.astroCow;
  assert.equal(first?.source, preview?.source);
  assert.ok(Object.values(r.textures).length > names.length);
  company.paint(
    () => {
      assert.equal(r.textures.timeMachine?.source, first?.source);
      assert.equal(r.textures.printer?.source, first?.source);
    },
    r,
    createGame(),
    0,
    0,
  );
  company.stream(r, true);
  await waitForDetails();
  assert.deepEqual(calls.slice(3), [path('laboratory')]);
  assert.notEqual(r.textures.astroCow?.source, first?.source);
  assert.equal(r.textures.astroCow?.source, r.textures.printer?.source);
  company.stream(r, false);
  assert.equal(r.textures.brainJar?.source, first?.source);
  company.stream(r, true);
  await waitForDetails();
  assert.equal(calls.length, 4);
  assert.equal(
    Object.getOwnPropertyDescriptor(r.textures, 'astroCow')?.writable,
    true,
  );
});
