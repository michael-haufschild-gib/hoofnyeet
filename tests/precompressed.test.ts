import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  readdir,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { packFile, servePacked } from '../scripts/vite/precompressed';
import { media } from './support/audio/production';

async function preview(t: TestContext, file: string, original: Buffer) {
  const root = await mkdtemp(join(tmpdir(), 'hoof-preview-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'assets'));
  const source = join(root, file);
  await writeFile(source, original);
  await packFile(root, file);
  assert.deepEqual(
    brotliDecompressSync(await readFile(source + '.br')),
    original,
  );
  assert.deepEqual(gunzipSync(await readFile(source + '.gz')), original);
  const handler = servePacked(root);
  const server = createServer((req, res) =>
    handler(req, res, () => {
      res.statusCode = 404;
      res.end();
    }),
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.close();
  });
  const address = server.address();
  if (!address || typeof address === 'string')
    assert.fail('No preview address');
  const url = 'http://127.0.0.1:' + address.port + '/';
  function get(path: string, accepted: string, method = 'GET') {
    return fetch(url + path, {
      headers: { 'Accept-Encoding': accepted },
      method,
    });
  }
  const types = new Set<string | null>();
  for (const [accept, codec] of [
    ['gzip, br', 'br'],
    ['gzip', 'gzip'],
    ['br;q=0.1, gzip;q=0.9', 'gzip'],
    ['gzip;q=0, *;q=1', 'br'],
  ] as const) {
    const response = await get(file + '?v=test', accept);
    assert.equal(response.status, 200);
    types.add(response.headers.get('content-type'));
    assert.equal(response.headers.get('content-encoding'), codec);
    assert.equal(response.headers.get('vary'), 'Accept-Encoding');
    assert.match(response.headers.get('cache-control') ?? '', /immutable/);
    assert.ok(Number(response.headers.get('content-length')) < original.length);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), original);
  }
  const meta = await get(file, 'br', 'HEAD');
  types.add(meta.headers.get('content-type'));
  assert.equal(meta.headers.get('content-encoding'), 'br');
  assert.equal((await meta.arrayBuffer()).byteLength, 0);
  assert.equal((await get(file, 'gzip;q=0,br;q=0')).status, 404);
  assert.equal((await get(file, 'identity')).status, 404);
  assert.equal((await get('assets/missing-DDaaabba.js', 'br')).status, 404);
  assert.equal((await get('assets/%2f%2e%2e%2f' + file, 'br')).status, 404);
  const partial = await fetch(url + file, {
    headers: { 'Accept-Encoding': 'br', Range: 'bytes=0-255' },
  });
  assert.equal(partial.status, 404, 'range requests use the original file');
  return [...types];
}

void test('packed preview streams the original physics bytes with the WebAssembly MIME type and negotiates browser preferences', async (t) => {
  const binary = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
  const original = Buffer.concat([
    binary,
    ...Array.from({ length: 2500 }, () => Buffer.from([0, 1, 0])),
  ]);
  const file = 'assets/rapier-mvp-CKTuThKQ.wasm';
  assert.deepEqual(await preview(t, file, original), ['application/wasm']);
});

void test('Brotli and gzip preserve every MP3 byte of the opening sound bank', async (t) => {
  const first = media.banks[0];
  if (!first) assert.fail('Missing opening bank');
  assert.deepEqual(await preview(t, first.fileName, first.source), [
    'application/octet-stream',
  ]);
});

void test('skip tiny chunks, artwork, maps, unversioned names and paths outside the output directory', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'hoof-bundle-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'assets'));
  for (const file of [
    'assets/faces-dddddddd.avif',
    '../assets/name-deadbeef.js',
    'assets/inner/name-deadbeef.js',
    'assets/index.js',
    'assets/bundle-deadbeef.js.map',
    'assets/data-1a2b3c4d5e6f.bin',
    'assets/effects-deadbeef.bin',
    'assets/effects-1a2b3c4d5e6f.bin.map',
    'assets/inner/effects-1a2b3c4d5e6f.bin',
  ])
    await packFile(dir, file);
  const name = 'assets/lazy-aabb22cc.js';
  await writeFile(join(dir, name), 'export const stage=1;');
  await packFile(dir, name);
  assert.deepEqual(await readdir(join(dir, 'assets')), ['lazy-aabb22cc.js']);
});
