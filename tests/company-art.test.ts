import assert from 'node:assert/strict';
import test from 'node:test';
import { stat } from 'node:fs/promises';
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
  assert.ok(paths.length > 0 && paths.length <= 3);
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

void test('pausing holds queued sheets before upload and resumes from the remaining cast', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const original = r.textures.captain;
  const wait = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  const read = t.mock.method(r.artwork, 'load', async (src: string) => {
    const image = await load(src);
    await wait.promise;
    return image;
  });
  const upload = t.mock.method(r.uploads,'warm',async()=>{});
  r.streamCompany(true);
  const pending = r.prepareCompany();
  assert.equal(read.mock.callCount(),3);
  session.screen='game';
  session.state.paused = true;
  session.publish();
  wait.resolve();
  await pending;
  assert.equal(read.mock.callCount(),3);
  assert.equal(upload.mock.callCount(),0);
  assert.equal(r.textures.captain,original);
  r.streamCompany(true);
  await r.prepareCompany();
  assert.equal(upload.mock.callCount(),names.length);
  assert.notEqual(r.textures.captain,original);
});

void test('a cold film keeps a complete, frozen cast when one optional sheet stalls',async(t)=>{
  const {r}=theatre(t);
  t.after(()=>r.dispose());
  await r.load();
  const original = r.textures.captain;
  const wait = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork,'load',async(src:string)=>{
    const image = await load(src);
    if (src===path('airsick')) await wait.promise;
    return image;
  });
  const stale = r.prepareCompany();
  const {createGame}=await import('../lib/game/game-state');
  const giveUp = setTimeout(()=>wait.resolve(),1300);
  try {
    await r.prepareOutfits([createGame()],80);
    assert.equal(r.textures.captain,original);
    assert.notEqual(r.textures.chipper?.source,original?.source);
  } finally {
    clearTimeout(giveUp);
    wait.resolve();
  }
  await stale;
  assert.equal(r.textures.captain,original);
});
