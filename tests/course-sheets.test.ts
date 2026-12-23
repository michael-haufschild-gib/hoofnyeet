import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { loadTextures, type Texture } from 'pixi.js';
import sheets from '../lib/game/art/prop-frames.json';
import { artGeometry } from '../lib/game/art/geometry';
import { GameRenderer } from '../lib/game/renderer';
import {
  loadArtwork,
  loadBackdrop,
  releaseAtlases,
} from '../lib/game/renderer/course-art';

const sprites: Record<string, string> = JSON.parse(
  await fs.readFile('public/art/sprites.json', 'utf8'),
);
const stamps = new Set([
  'ink-trail',
  'ink-gentle',
  'ink-paper',
  'ink-straw',
  'ink-pool',
  'ink-syrup1',
  'ink-syrup2',
  'ink-syrup3',
]);
const extras = [
  'brain',
  'heart',
  'tooth',
  'skin',
  'bouquet',
  'sausage',
  'turnstile',
  'splat',
  'droplet',
];
const manifest: Record<string, string> = { ...sprites };
for (const key of extras) manifest[key] = '/art/carnage/' + key + '.webp';

function sprite(textures: Record<string, Texture>, key: string) {
  const found = textures[key];
  if (!found) assert.fail('Missing sprite ' + key);
  return found;
}

void test('a live run and export share four sources for the full cast before the Moon borrows a helmet', async (t) => {
  const requests: string[] = [];
  let decoded = 0;
  let closed = 0;
  if (loadTextures.config) loadTextures.config.preferWorkers = false;
  Object.assign(globalThis, {
    document: {
      baseURI: 'https://play.invalid/',
      createElement: () => new EventTarget(),
      fonts: { load: async () => [] },
    },
    async createImageBitmap(blob: Blob) {
      const { width, height } = await sharp(
        await blob.arrayBuffer(),
      ).metadata();
      // The question whether this browser reads AVIF is not a picture.
      if (width === 1) return { width, height, close: () => {} };
      decoded++;
      return { width, height, close: () => closed++ };
    },
  });
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    requests.push(path);
    return new Response(Uint8Array.from(await fs.readFile('public' + path)));
  });
  const live = new GameRenderer(document.createElement('canvas'), 1);
  const clip = new GameRenderer(document.createElement('canvas'), 1);
  const [screen, movie] = await Promise.all([
    loadArtwork(live),
    loadArtwork(clip),
  ]);
  Object.assign(live.textures, screen);
  Object.assign(clip.textures, movie);
  await Promise.all([loadBackdrop(live, 'farm'), loadBackdrop(clip, 'farm')]);
  const originals = Object.values(manifest);
  const originalsFetched = requests.filter((path) => originals.includes(path));
  const dome = 'astronaut-helmet';
  assert.equal(live.textures[dome], undefined);
  const textures = Object.keys(manifest)
    .filter((key) => key !== dome)
    .map((key) => sprite(live.textures, key));
  const sources = new Set(textures.map((texture) => texture.source));
  const uploads: number[] = [];
  await live.uploads.warm(
    {
      upload: async (batch) => {
        if (!Array.isArray(batch))
          assert.fail('Expected batched source upload');
        uploads.push(batch.length);
      },
    },
    textures,
  );
  assert.equal(sources.size, 4);
  assert.deepEqual(uploads, [4]);
  assert.deepEqual(originalsFetched.sort(), [
    '/art/sprites/head.webp',
    '/art/sprites/torso.webp',
  ]);
  assert.equal(
    requests.filter((path) => path.startsWith('/arcade/props-')).length,
    2,
  );
  assert.equal(
    requests.filter((path) => path === '/art/sprites.json').length,
    2,
  );
  const face = sprite(live.textures, 'offended-head');
  const second = sprite(clip.textures, 'offended-head');
  assert.equal(face.source, second.source);
  assert.notEqual(face, second);
  const splash = sprite(live.textures, 'splat');
  for (const { source } of [face, splash]) {
    assert.equal(source.autoGenerateMipmaps, true);
    assert.equal(source.lodMaxClamp, 2);
    assert.equal(source.style.mipmapFilter, 'nearest');
    assert.equal(source.style.minFilter, 'linear');
    assert.equal(source.style.magFilter, 'linear');
  }
  assert.equal(splash, screen.splat);
  assert.notEqual(splash, clip.textures.splat);
  await Promise.all([loadBackdrop(live, 'moon'), loadBackdrop(clip, 'moon')]);
  assert.equal(requests.filter((url) => url === sprites[dome]).length, 1);
  for (const [key, path] of Object.entries(manifest)) {
    const { width, height } = await sharp('public' + path).metadata();
    const texture = sprite(live.textures, key);
    assert.deepEqual([texture.width, texture.height], [width, height], key);
    assert.equal(texture.source, sprite(clip.textures, key).source, key);
    const { x, y, right, bottom } = texture.frame;
    const u = texture.uvs;
    assert.deepEqual(
      [
        u.x0 * texture.source.width,
        u.y0 * texture.source.height,
        u.x2 * texture.source.width,
        u.y2 * texture.source.height,
      ],
      [x, y, right, bottom],
      key,
    );
  }
  const source = face.source;
  releaseAtlases(clip.textures);
  clip.dispose();
  source.unload();
  assert.equal(splash.destroyed, false);
  assert.equal(second.destroyed, true);
  assert.equal(face.destroyed, false);
  assert.equal(source.destroyed, false);
  assert.equal(closed, 0);
  releaseAtlases(live.textures);
  live.dispose();
  assert.equal(splash.destroyed, true);
  assert.equal(face.destroyed, true);
  assert.equal(source.destroyed, true);
  assert.equal(closed, decoded);
});

type Cell = {
  left: number;
  top: number;
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
};
const maps: Record<string, Record<string, Cell>> = sheets;

function cleanGutter(
  key: string,
  rect: Cell,
  pixels: Buffer,
  sheet: { width: number; height: number },
) {
  const { left, top, width, height } = rect;
  assert.ok(
    left >= 2 &&
      top >= 2 &&
      left + width <= sheet.width - 2 &&
      top + height <= sheet.height - 2,
    key,
  );
  for (let y = -2; y < height + 2; y++) {
    for (let x = -2; x < width + 2; x++) {
      if (y >= 0 && y < height && x >= 0 && x < width) continue;
      const alpha = pixels[((top + y) * sheet.width + left + x) * 4 + 3];
      if (alpha !== 0) assert.fail(key + ' bleeds at ' + x + ',' + y);
    }
  }
}

// Transparent edges can supply the gutter. Never overlap a WebP chroma
// block, even when both neighbours already have two clear pixels.
function separate(a: Cell, b: Cell) {
  return (
    a.left + a.width <= b.left ||
    b.left + b.width <= a.left ||
    a.top + a.height <= b.top ||
    b.top + b.height <= a.top
  );
}

function paintedContacts(
  key: string,
  rect: Cell,
  pixels: Buffer,
  size: number,
) {
  // Rounding and downsizing can move an antialiased contour by one texel.
  for (const [u, v] of artGeometry(key).hull) {
    if (u === undefined || v === undefined)
      assert.fail('Incomplete ' + key + ' hull');
    const left = rect.left + Math.round(u * rect.width);
    const top = rect.top + Math.round(v * rect.height);
    let peak = 0;
    for (let y = top - 1; y <= top + 1; y++) {
      for (let x = left - 1; x <= left + 1; x++)
        peak = Math.max(peak, pixels.readUInt8((y * size + x) * 4 + 3));
    }
    assert.ok(peak >= 128, key + ' misses contact at ' + u + ',' + v);
  }
}

void test('power of two sheets keep clear gutters and lower transfer and decoded costs', async () => {
  const packed = new Set<string>();
  const dimensions: number[][] = [];
  let bytes = 0;
  let area = 0;
  for (const [name, frames] of Object.entries(maps)) {
    const path = 'public/arcade/' + name + '.webp';
    const file = await fs.readFile(path);
    const digest = createHash('sha256').update(file).digest('hex');
    assert.equal(name, 'props-' + digest.slice(0, 12));
    const { data, info } = await sharp(file)
      .raw()
      .toBuffer({ resolveWithObject: true });
    dimensions.push([info.width, info.height, info.channels]);
    const previous: Cell[] = [];
    for (const [key, rect] of Object.entries(frames)) {
      assert.equal(packed.has(key), false, key);
      const isSprite = key in sprites;
      const folder = isSprite ? 'sprites' : 'carnage';
      if (!stamps.has(key))
        assert.equal(manifest[key], '/art/' + folder + '/' + key + '.webp');
      assert.ok(
        previous.every((other) => separate(rect, other)),
        key,
      );
      assert.equal((rect.left | rect.top) % 2, 0, key + ' chroma grid');
      cleanGutter(key, rect, data, info);
      if (isSprite) paintedContacts(key, rect, data, info.width);
      previous.push(rect);
      packed.add(key);
    }
    bytes += file.length;
    area += info.width * info.height;
  }
  assert.deepEqual(dimensions, [
    [1024, 1024, 4],
    [1024, 1024, 4],
  ]);
  for (const key of stamps) assert.ok(packed.delete(key), key);
  assert.equal(packed.size, 61);
  assert.ok(bytes < 480 * 1024, bytes + ' shared prop bytes');
  const standalone: string[] = [];
  let originalBytes = 0;
  let originalArea = 0;
  for (const [key, path] of Object.entries(manifest)) {
    const { width, height } = await sharp('public' + path).metadata();
    const length = (await fs.stat('public' + path)).size;
    originalBytes += length;
    originalArea += width * height;
    if (packed.has(key)) continue;
    standalone.push(key);
    bytes += length;
    area += width * height;
  }
  assert.deepEqual(standalone.sort(), ['astronaut-helmet', 'head', 'torso']);
  assert.ok(bytes <= originalBytes * 0.4, bytes + ' sprite bytes');
  assert.ok(area <= originalArea * 0.55, area + ' decoded pixels');
});

function comparePaint(original: Buffer, frame: Buffer) {
  let intersection = 0;
  let union = 0;
  let visible = 0;
  let error = 0;
  for (let i = 0; i < original.length; i += 4) {
    const a = original.readUInt8(i + 3);
    const b = frame.readUInt8(i + 3);
    if (a + b < 24) continue;
    if (a >= 128 || b >= 128) union++;
    if (a >= 128 && b >= 128) intersection++;
    visible++;
    for (let channel = 0; channel < 3; channel++) {
      const source = original.readUInt8(i + channel) * a;
      const atlas = frame.readUInt8(i + channel) * b;
      error += Math.abs(source - atlas) / 255;
    }
  }
  return { overlap: intersection / union, mean: error / (visible * 3) };
}

async function verifyPaint(format: 'avif' | 'webp') {
  let bytes = 0;
  for (const [name, frames] of Object.entries(maps)) {
    const path = 'public/arcade/' + name + '.' + format;
    bytes += (await fs.stat(path)).size;
    const { data, info } = await sharp(path)
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (const [key, rect] of Object.entries(frames)) {
      if (stamps.has(key)) continue;
      const scale = Math.min(
        1,
        192 / Math.max(rect.logicalWidth, rect.logicalHeight),
      );
      const w = Math.round(rect.logicalWidth * scale);
      const h = Math.round(rect.logicalHeight * scale);
      const original = await sharp('public' + manifest[key])
        .resize(w, h, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      const frame = await sharp(data, { raw: info })
        .extract(rect)
        .resize(w, h, { fit: 'fill' })
        .raw()
        .toBuffer();
      const { overlap, mean } = comparePaint(original, frame);
      assert.ok(overlap > 0.995, key + ' silhouette overlap ' + overlap);
      assert.ok(mean < 8, key + ' premultiplied colour error ' + mean);
    }
  }
  return bytes;
}

void test('packed frames retain the standalone silhouette and paint at an equal display size', async () => {
  const webp = await verifyPaint('webp');
  const avif = await verifyPaint('avif');
  assert.ok(
    avif <= webp - 125 * 1024,
    'Saved ' + (webp - avif) + ' prop bytes',
  );
});
