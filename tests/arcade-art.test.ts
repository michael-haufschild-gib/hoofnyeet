import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { REGULARS } from '../lib/game/catalogue/crew';
import { WORLDS } from '../lib/game/content';
import bandwagon from '../lib/game/art/bandwagon-frames.json';
import cargo from '../lib/game/art/cargo-frames.json';
import crew from '../lib/game/art/crew-frames.json';
import dentures from '../lib/game/art/gnashers-frames.json';
import weather from '../lib/game/art/weather-frames.json';
import fans from '../lib/game/art/fans-frames.json';
import { artGeometry } from '../lib/game/art/geometry';

type Frame = { left: number; top: number; width: number; height: number };

async function checkSeams(
  sheet: string,
  frames: Record<string, Frame>,
  size: [number, number],
  kilobytes: number,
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
    for (let y = -2; y < rect.height + 2; y++) {
      for (let x = -2; x < rect.width + 2; x++) {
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

async function checkAtlas(sheet: keyof typeof atlases) {
  const frames = atlases[sheet];
  const atlas = sharp('public/arcade/' + sheet + '.webp');
  const { width, height } = await atlas.metadata();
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
          assert.equal(pixels[x + y * rect.width], 0, `${id} at ${x},${y}`);
      }
    }
    for (const [u, v] of geometry.hull) {
      if (u === undefined || v === undefined)
        assert.fail(id + ' has an incomplete contact');
      const x = Math.round(u * rect.width);
      const y = Math.round(v * rect.height);
      assert.ok(
        (pixels[x + y * rect.width] ?? 0) > 120,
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
});

void test('cargo atlas keeps clean gutters and body hulls in contact with each sprite', async () => {
  assert.deepEqual(await checkAtlas('cargo'), [480, 320]);
});

void test('each park has a continuous trackside rail and six cheering fans share one small sheet', async () => {
  const file = 'public/arcade/fans.webp';
  const sheet = sharp(file);
  const { width, height } = await sheet.metadata();
  assert.deepEqual([width, height], [1024, 512]);
  assert.ok((await fs.stat(file)).size < 100 * 1024);
  const entries = Object.entries(fans);
  const courses = Object.keys(REGULARS);
  assert.equal(entries.length, courses.length * 2);
  for (const course of courses) assert.ok(course + 'Rail' in fans);
  for (const [id, frame] of entries) {
    const fan = id.endsWith('Fan');
    const row = sheet.clone().extract(frame);
    const data = await row.extractChannel(3).raw().toBuffer();
    const edge = frame.width * 3;
    assert.equal(data.subarray(0, edge).some(Boolean), false, id);
    assert.equal(data.subarray(-edge).some(Boolean), false, id);
    assert.ok(data.filter((a) => a > 120).length > data.length * 0.15, id);
    if (fan) continue;
    assert.deepEqual([frame.width, frame.height], [1024, 64]);
    for (let y = 0; y < frame.height; y++) {
      const start = y * frame.width;
      const first = data[start] ?? -1;
      const last = data[start + frame.width - 1] ?? -1;
      assert.ok(Math.abs(first - last) <= 1, 'seam on ' + id + ' row ' + y);
    }
  }
});

void test('compact title sheets and responsive artwork fit the small-screen download budget', async () => {
  const resources = [
    'buttercup-640',
    'wordmark-608',
    'pasture-960',
    'arcade-icons',
    'crew',
  ];
  let bytes = 0;
  let decoded = 0;
  for (const name of resources) {
    const path = `public/arcade/${name}.webp`;
    const meta = await sharp(path).metadata();
    assert.equal(meta.hasAlpha, !name.startsWith('pasture'), name);
    decoded += meta.width * meta.height * 4;
    bytes += (await fs.stat(path)).size;
  }
  assert.ok(decoded < 8 * 1024 * 1024, `${decoded} decoded title bytes`);
  assert.ok(bytes < 440 * 1024, `${bytes} compressed title bytes`);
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

void test('every AVIF title drawing keeps its WebP fallback dimensions and alpha in a smaller file', async () => {
  for (const [name, widths] of [
    ['wordmark', [608, 816, 1088]],
    ['buttercup', [640, 864, 1200]],
  ] as const) {
    for (const width of widths) {
      const path = `public/arcade/${name}-${width}`;
      const webp = await fs.readFile(path + '.webp');
      const avif = await fs.readFile(path + '.avif');
      const { height } = await sharp(webp).metadata();
      const image = await sharp(avif).metadata();
      assert.equal(image.width, width);
      assert.equal(image.height, height);
      assert.equal(image.hasAlpha, true);
      assert.equal(image.mediaType, 'image/avif');
      assert.equal(image.compression, 'av1');
      assert.ok(avif.length < webp.length, path);
    }
  }
});
