import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { CELL, frames as guestFrames } from '../lib/game/effects/deluge/ink';
import { REGULARS } from '../lib/game/catalogue/crew';
import { WORLDS } from '../lib/game/content';
import bandwagon from '../lib/game/art/bandwagon-frames.json';
import cargo from '../lib/game/art/cargo-frames.json';
import crew from '../lib/game/art/crew-frames.json';
import dentures from '../lib/game/art/gnashers-frames.json';
import weather from '../lib/game/art/weather-frames.json';
import { TRACKSIDE_FANS } from '../lib/game/catalogue/kits';
import { artGeometry } from '../lib/game/art/geometry';

type Frame = { left: number; top: number; width: number; height: number };

async function checkSeams(
  sheet: string,
  frames: Record<string, Frame>,
  size: [number, number],
  kilobytes: number,
  gap = 2,
) {
  const path = 'public/arcade/' + sheet + '.webp';
  const { data, info } = await sharp(path)
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  assert.deepEqual([width, height], size);
  assert.ok((await fs.stat(path)).size < kilobytes * 1024);
  for (const [key, rect] of Object.entries(frames)) {
    let filled = 0;
    for (let y = -gap; y < rect.height + gap; y++) {
      for (let x = -gap; x < rect.width + gap; x++) {
        const alpha = data[(y + rect.top) * width + x + rect.left] ?? -1;
        if (x < 0 || y < 0 || x >= rect.width || y >= rect.height)
          assert.equal(alpha, 0, key);
        else if (alpha > 140) filled++;
      }
    }
    assert.ok(filled > rect.width * rect.height * 0.25, key);
  }
}

void test('the weather troupe shares one small atlas with transparent seams', async () => {
  assert.deepEqual(Object.keys(weather), [
    'barometer',
    'singed',
    'xray-head',
    'moustache',
    'bowler',
    'frog',
    'herring',
  ]);
  await checkSeams('weather', weather, [1024, 512], 128);
});

void test('the eyewitness keeps its eyes off the dental work on a single 512 px sheet', async () => {
  assert.deepEqual(Object.keys(dentures), [
    'upperPlate',
    'lowerPlate',
    'tongueBed',
    'eyewitness',
  ]);
  await checkSeams('gnashers', dentures, [512, 512], 90);
});

void test('the singer, gestures, musical note and four moving carriage parts share a 512 px sheet', async () => {
  assert.deepEqual(Object.keys(bandwagon), [
    'soprano',
    'wagonWheel',
    'stocking',
    'buckle',
    'valance',
    'bellows',
    'operaPoint',
    'baton',
    'quaver',
  ]);
  await checkSeams('bandwagon', bandwagon, [512, 512], 90);
});

const atlases = { crew, cargo };

async function checkAtlas(sheet: keyof typeof atlases, format = 'webp') {
  const frames = atlases[sheet];
  const atlas = sharp('public/arcade/' + sheet + '.' + format);
  const { width, height } = await atlas.metadata();
  // AVIF compresses alpha too. Allow four levels of rounding on the
  // antialiased contour and require half opacity within one texel.
  const gutter = format === 'avif' ? 1 : 0;
  const contact = format === 'avif' ? 116 : 120;
  const used = new Set<string>();
  for (const [id, rect] of Object.entries(frames)) {
    const pixels = await atlas
      .clone()
      .extract(rect)
      .extractChannel(3)
      .raw()
      .toBuffer();
    const geometry = artGeometry(id);
    assert.deepEqual(
      [geometry.width, geometry.height],
      [rect.width, rect.height],
      id,
    );
    const occupied = pixels.filter((alpha) => alpha > 120);
    assert.ok(occupied.length > pixels.length * 0.25, `${id} fills its cell`);
    for (let y = 0; y < rect.height; y++) {
      for (let x = 0; x < rect.width; x++) {
        if (x < 4 || y < 4 || x >= rect.width - 4 || y >= rect.height - 4)
          assert.ok(
            pixels.readUInt8(x + y * rect.width) <= gutter,
            `${id} at ${x},${y}`,
          );
      }
    }
    for (const [u, v] of geometry.hull) {
      if (u === undefined || v === undefined)
        assert.fail(id + ' has an incomplete contact');
      const x = Math.round(u * rect.width);
      const y = Math.round(v * rect.height);
      const index = x + y * rect.width;
      if (format === 'avif') {
        const neighbors = [-rect.width, -1, 0, 1, rect.width];
        assert.ok(
          neighbors.some((n) => pixels.readUInt8(index + n) >= 128),
          id,
        );
      }
      assert.ok(
        pixels.readUInt8(index) > contact,
        `${id} has an invisible contact at ${x},${y}`,
      );
    }
    used.add(`${rect.left},${rect.top}`);
  }
  assert.equal(used.size, 6);
  return [width, height];
}

void test('all course previews use the same opaque 3:2 backdrop as the camera', async () => {
  const urls = new Set(WORLDS.map((course) => course.art));
  assert.equal(urls.size, WORLDS.length);
  for (const url of urls) {
    assert.match(url, /^\/(art|arcade)\/[a-z-]+\.webp$/);
    const path = 'public' + url;
    const image = await sharp(path).metadata();
    assert.equal(image.hasAlpha, false, url);
    assert.equal(image.width * 2, image.height * 3, url);
    assert.ok(image.width <= 1536, url);
    if (url.includes('borrowed-farm'))
      assert.ok((await fs.stat(path)).size < 125 * 1024);
  }
});

void test('crew atlas keeps clean gutters and body hulls in contact with each sprite', async () => {
  assert.deepEqual(await checkAtlas('crew'), [768, 512]);
  assert.deepEqual(await checkAtlas('crew', 'avif'), [768, 512]);
});

void test('cargo atlas keeps clean gutters and body hulls in contact with each sprite', async () => {
  assert.deepEqual(await checkAtlas('cargo'), [480, 320]);
});

void test('the six original parks each keep a continuous rail and six separate fans within the old sheet budget', async () => {
  const courses = Object.keys(REGULARS);
  const files = [
    ...TRACKSIDE_FANS.map((name) => 'fan-' + name),
    ...courses.map((course) => 'rail-' + course),
  ];
  assert.equal(new Set(files).size, courses.length * 2);
  let bytes = 0;
  for (const id of files) {
    const file = 'public/arcade/' + id + '.webp';
    bytes += (await fs.stat(file)).size;
    const { data, info } = await sharp(file)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    const edge = width * 3;
    assert.equal(data.subarray(0, edge).some(Boolean), false, id);
    assert.equal(data.subarray(-edge).some(Boolean), false, id);
    assert.ok(data.filter((a) => a > 120).length > data.length * 0.15, id);
    const fan = id.startsWith('fan-');
    assert.deepEqual([width, height], fan ? [128, 128] : [1024, 64]);
    for (let y = 0; y < height; y++) {
      const start = y * width;
      const first = data[start] ?? -1;
      const last = data[start + width - 1] ?? -1;
      assert.ok(Math.abs(first - last) <= 1, 'seam on ' + id + ' row ' + y);
      if (fan) assert.equal(first + last, 0, id);
    }
  }
  assert.ok(bytes < 100 * 1024, String(bytes));
});

void test('the poster fits one menu sheet and one meadow without the six-animal cast', async () => {
  const resources = [
    'buttercup-640',
    'wordmark-608',
    'pasture-960',
    'arcade-icons',
  ];
  for (const [type, limit] of [
    ['webp', 300],
    ['avif', 215],
  ] as const) {
    let bytes = 0;
    let decoded = 0;
    for (const name of resources) {
      const path = `public/arcade/${name}.${type}`;
      const meta = await sharp(path).metadata();
      assert.equal(meta.hasAlpha, !name.startsWith('pasture'), name);
      decoded += meta.width * meta.height * 4;
      bytes += (await fs.stat(path)).size;
    }
    assert.ok(decoded < 5.5 * 1024 * 1024, `${decoded} decoded title bytes`);
    assert.ok(bytes < limit * 1024, `${bytes} compressed title bytes`);
  }
});

void test('every finishing boot meets the ground on the same line with no crop bleed', async () => {
  for (const { id: world } of WORLDS) {
    const path = 'public/arcade/stomp-' + world + '.webp';
    const { data, info } = await sharp(path)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    assert.equal(width, height);
    const sole = (height * 31) / 32;
    const rows = Array.from({ length: height }, (_, row) =>
      data.subarray(row * width, (row + 1) * width),
    );
    assert.equal(
      rows.some((row) => row[0] || row[width - 1]),
      false,
      world,
    );
    const last = rows.map((row) => row.some((a) => a > 128)).lastIndexOf(true);
    assert.ok(last >= sole - 4 && last < sole, world + ' sole at ' + last);
    assert.ok(
      rows.slice(sole + 2).every((row) => row.every((a) => !a)),
      world,
    );
    assert.ok((await fs.stat(path)).size < 72 * 1024, world);
  }
});

void test('each pony has four distinct curtain calls with clean, transparent edges', async () => {
  const portraits = new Set<string>();
  for (const star of [
    'curtain',
    'curtain-pistachio',
    'curtain-bubblegum',
    'curtain-midnight',
  ]) {
    for (const mood of ['dizzy', 'cool', 'cup', 'doughnut']) {
      const file = 'public/arcade/' + star + '-' + mood + '.webp';
      const { data, info } = await sharp(file)
        .extractChannel(3)
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.deepEqual([info.width, info.height], [512, 512], file);
      let filled = 0,
        leaks = 0;
      data.forEach((alpha, i) => {
        const x = i % 512,
          y = Math.floor(i / 512);
        if (alpha > 135) filled++;
        if ((x < 10 || x > 501 || y < 10 || y > 501) && alpha > 8) leaks++;
      });
      assert.equal(leaks, 0, file);
      assert.ok(filled > 58000, file);
      assert.ok((await fs.stat(file)).size < 88 * 1024, file);
      portraits.add(data.toString('base64'));
    }
  }
  assert.equal(portraits.size, 16);
});

void test('the alternate cast and faces preserve over 99.9% of their WebP silhouettes', async () => {
  for (const name of ['faces', 'crew']) {
    const alpha = (format: string) =>
      sharp(`public/arcade/${name}.${format}`)
        .extractChannel(3)
        .raw()
        .toBuffer();
    const webp = await alpha('webp');
    const avif = await alpha('avif');
    let union = 0,
      intersection = 0,
      peak = 0;
    for (const [i, a] of webp.entries()) {
      const b = avif.readUInt8(i);
      peak = Math.max(peak, Math.abs(a - b));
      if (a >= 128 || b >= 128) union++;
      if (a >= 128 && b >= 128) intersection++;
    }
    assert.ok(peak <= 18, name + ' alpha difference ' + peak);
    assert.ok(
      intersection / union > 0.999,
      name + ' silhouette overlap ' + intersection / union,
    );
  }
});

void test('every AVIF drawing keeps its WebP fallback dimensions and alpha in a smaller file', async () => {
  for (const [name, widths] of [
    ['wordmark', [608, 816, 1088]],
    ['buttercup', [640, 864, 1024, 1200]],
    ['pasture', [960, 1672]],
    ['arcade-icons', [480]],
    ['faces', [576]],
    ['crew', [768]],
  ] as const) {
    for (const width of widths) {
      const path =
        'public/arcade/' + (widths.length === 1 ? name : name + '-' + width);
      const webp = await fs.readFile(path + '.webp');
      const avif = await fs.readFile(path + '.avif');
      const { height } = await sharp(webp).metadata();
      const image = await sharp(avif).metadata();
      assert.equal(image.width, width);
      assert.equal(image.height, height);
      assert.equal(image.hasAlpha, name !== 'pasture');
      assert.equal(image.mediaType, 'image/avif');
      assert.equal(image.compression, 'av1');
      const budget = name === 'faces' || name === 'crew' ? 0.8 : 1;
      assert.ok(avif.length < webp.length * budget, path);
    }
  }
});

void test('all 54 cast and spray cells have four clear texels on every side', async () => {
  const parts = Object.entries(guestFrames());
  assert.equal(parts.length, 54);
  assert.equal(
    new Set(parts.map(([, f]) => f.top * 9 * CELL + f.left)).size,
    54,
  );
  const inset = Object.fromEntries(
    parts.map(([key, f]) => [
      key,
      {
        left: f.left + 4,
        top: f.top + 4,
        width: f.width - 8,
        height: f.height - 8,
      },
    ]),
  );
  await checkSeams('giggle-guts', inset, [9 * CELL, 6 * CELL], 450, 4);
});
