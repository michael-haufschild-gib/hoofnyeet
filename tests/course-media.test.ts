import { MUSIC_AUDIO } from '../lib/game/audio/mix/backing';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { actsFor, voices } from '../lib/game/special/bank';
import { WORLDS } from '../lib/game/content';
import { wipeouts } from '../lib/game/crash/injury/catalogue';
import { EFFECT_AUDIO } from '../lib/game/catalogue/audio-assets';
import { companySheets, guestSheets, sheets } from '../lib/game/renderer/atlas';
import { songPrint } from '../scripts/vite/song-prints';
import { courseMedia, versionCourseMedia } from '../scripts/vite/course-media';
import { spritePaths } from '../lib/game/renderer/asset-loading';
import { hasSlimPrint } from '../lib/game/data/slim-prints';
import sprites from '../public/art/sprites.json';

const loose = [
  ['torso', '/art/sprites/torso.webp'],
  ['head', '/art/sprites/head.webp'],
];

void test('production can start the shared sheets without a sprite manifest request', async (t) => {
  const plugin = versionCourseMedia();
  assert.equal(plugin.apply, 'build');
  const source = plugin.config().define.__HOOF_SPRITE_PATHS__;
  if (!source) assert.fail('Missing production sprite paths');
  const entries: unknown = JSON.parse(source);
  assert.deepEqual(entries, loose);
  Reflect.set(globalThis, '__HOOF_SPRITE_PATHS__', entries);
  t.after(() => {
    Reflect.deleteProperty(globalThis, '__HOOF_SPRITE_PATHS__');
  });
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected manifest request');
  });
  const job = new AbortController();
  assert.deepEqual(await spritePaths(job.signal), loose);
  job.abort();
  await assert.rejects(spritePaths(job.signal), { name: 'AbortError' });
  assert.equal(network.mock.callCount(), 0);
});

void test('development validates packed paths before loading loose art and picks up new sprites on retry', async (t) => {
  const { signal } = new AbortController();
  const extra = '/art/sprites/hat-2.webp';
  const responses = [
    { ...sprites, tnt: '/art/sprites/head.webp' },
    { ...sprites, '../hat': '/art/sprites/../hat.webp' },
    { ...sprites, 'hat-2': extra },
  ];
  t.mock.method(
    globalThis,
    'fetch',
    async (path: string, options: RequestInit) => {
      assert.equal(path, '/art/sprites.json');
      assert.equal(options.signal, signal);
      return Response.json(responses.shift());
    },
  );
  await assert.rejects(spritePaths(signal), /Sprite list/);
  await assert.rejects(spritePaths(signal), /Sprite list/);
  assert.deepEqual(await spritePaths(signal), [...loose, ['hat-2', extra]]);
});

void test('packed frames, guest costumes, lodgers and every recorded sound have matching production media revisions', () => {
  const { urls, prints } = courseMedia();
  const recorded = [
    '/arcade/crew.avif',
    '/arcade/faces.avif',
    '/arcade/butchery.webp',
    ...Object.keys(sheets)
      .filter((name) => name.startsWith('props-'))
      .map((name) => '/arcade/' + name + '.avif'),
    '/arcade/kit-actions.webp',
    ...WORLDS.map(({ id }) => '/arcade/stomp-' + id + '.webp'),
    '/arcade/stomp-santa.webp',
    ...wipeouts.map((id) => '/arcade/wipeout-' + id + '.webp'),
    ...[
      ...Object.keys(sheets),
      ...Object.keys(companySheets),
      ...Object.keys(guestSheets),
      'lodger-0',
      'lodger-1',
      'lodger-2',
      'lodger-3',
    ]
      .filter((name) => !name.startsWith('props-'))
      .map((name) => '/arcade/' + name + '.webp'),
    ...[...EFFECT_AUDIO, ...MUSIC_AUDIO].map(
      (name) => '/audio/' + name + '.mp3',
    ),
  ];
  // Of the jaws and the backdrops only the AVIF has a revision.
  const jaws = '/arcade/giggle-guts.webp';
  const slim = [...recorded, jaws, ...WORLDS.map(({ art }) => art)]
    .filter(hasSlimPrint)
    .map((path) => path.replace(/webp$/, 'avif'));
  const paths = [...recorded, ...slim];
  assert.deepEqual(Object.keys(urls).sort(), paths.sort());
  for (const path of paths) {
    const song = prints.get(path);
    const bytes = song?.source ?? readFileSync('public' + path);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const publicUrl = urls[path];
    if (!publicUrl) assert.fail('Missing media URL');
    const expected = song
      ? '/assets/' + song.id + '-' + hash + '.mp3'
      : path + '?v=' + hash;
    assert.equal(publicUrl, expected);
  }
});

void test('production loops keep the master URLs usable and every audible MP3 packet intact', () => {
  assert.equal(songPrint(Buffer.alloc(0), 'unreviewed'), undefined);
  const { prints, urls } = courseMedia();
  assert.equal(prints.size, 9);
  let saved = 0;
  for (const [path, print] of prints) {
    assert.equal(urls[path], '/' + print.fileName);
    const master = readFileSync('public' + path);
    const { source, skip } = print;
    assert.deepEqual(source.subarray(0, 44), master.subarray(0, 44));
    assert.deepEqual(source.subarray(216, 228), master.subarray(216, 228));
    assert.equal(source.readUInt32BE(92), source.length - 44);
    assert.equal(source.readUInt32BE(228), source.length - 44);
    const start = Math.round((skip * 44100) / 1152);
    assert.equal(start % 49, 0);
    const lead = start ? 2 : 0;
    if (lead) {
      const second = boundary(source, 1);
      assert.equal(source.readUInt16BE(361) >>> 7, 0);
      assert.equal(source.readUInt16BE(second + 4) >>> 7, second - 357 - 36);
      for (let frame = 0; frame < lead; frame++) {
        const payload = source.subarray(
          boundary(source, frame) + 36,
          boundary(source, frame + 1),
        );
        const original = boundary(master, start + frame) + 36;
        assert.ok(
          payload.equals(master.subarray(original, original + payload.length)),
          path,
        );
      }
    }
    const first = boundary(master, start + lead);
    const audio = source.subarray(boundary(source, lead));
    assert.ok(audio.equals(master.subarray(first, first + audio.length)), path);
    assert.equal(boundary(source, source.readUInt32BE(88)), source.length);
    saved += master.length - source.length;
  }
  assert.ok(saved > 1_000_000, String(saved));
});

function boundary(stream: Buffer, count: number) {
  let at = 357;
  for (let i = 0; i < count; i++) {
    const word = stream.readUInt32BE(at);
    assert.equal(word >>> 10, 0x3ffedc);
    at += 313 + ((word >>> 9) & 1);
  }
  return at;
}

void test('each venue selects a complete trio and the same six cold encores', () => {
  const media = courseMedia();
  const all = media.stunts.flatMap((bank) => bank.lengths.map(([id]) => id));
  assert.equal(all.length, voices.length);
  assert.deepEqual(new Set(all), new Set(voices));
  for (const { id } of WORLDS) {
    const booked = new Set<string>(actsFor(id));
    const selected = media.stunts.filter((bank) =>
      bank.lengths.every(([key]) => booked.has(key)),
    );
    assert.deepEqual(
      selected.map((bank) => bank.lengths.length),
      [6, 3],
      id,
    );
    for (const { fileName, lengths, source } of selected) {
      assert.equal(
        fileName,
        'assets/effects-' +
          createHash('sha256').update(source).digest('hex').slice(0, 12) +
          '.bin',
      );
      assert.deepEqual(
        source,
        Buffer.concat(
          lengths.map(([key]) => readFileSync('public/audio/' + key + '.mp3')),
        ),
      );
    }
  }
});
