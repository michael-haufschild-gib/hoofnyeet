import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { HorseAudio } from '../lib/game/audio';
import { levelAudio } from '../lib/game/catalogue/audio-assets';
import { createGame } from '../lib/game/game-state';
import { courseMedia, versionCourseMedia } from '../scripts/vite/course-media';

const quick = { mode: 'quick', equipment: ['spring'] } as const;
const farm = levelAudio('farm', false, quick);
const media = courseMedia();
const rows = versionCourseMedia().config().define.__HOOF_SOUND_BANKS__;
const opening = media.banks[0];
if (!opening) throw new Error('Missing launch bank');
const firstPath = '/' + opening.fileName;
const signature = (take: Uint8Array) =>
  createHash('sha256').update(take).digest('hex');

function booked(t: TestContext) {
  const requests: string[] = [];
  const decoded: string[] = [];
  const buffers = new Map<string, AudioBuffer>();
  const audio = new HorseAudio();
  // The mixer still owns decoding. Native decoders take the input buffer.
  Object.assign(audio, {
    buffers,
    context: {
      state: 'running',
      decodeAudioData: async (data: ArrayBuffer) => {
        decoded.push(signature(new Uint8Array(data)));
        structuredClone(data, { transfer: [data] });
        return { duration: 30 };
      },
      createBuffer: (_channels: number, size: number) => ({
        getChannelData: () => new Float32Array(size),
      }),
      close: async () => {},
    },
  });
  const name = '__HOOF_SOUND_BANKS__';
  Reflect.set(globalThis, name, JSON.parse(rows));
  t.after(() => {
    audio.dispose();
    Reflect.deleteProperty(globalThis, name);
  });
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  for (const bank of media.banks)
    files.set('/' + bank.fileName, Uint8Array.from(bank.source));
  const blocked = new Map<
    string,
    (signal?: AbortSignal | null) => Promise<Response>
  >();
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options?: RequestInit) => {
      requests.push(url);
      const wait = blocked.get(url);
      if (wait) return wait(options?.signal);
      return new Response(
        files.get(url) ?? Uint8Array.from(readFileSync('public' + url)),
      );
    },
  );
  const start = (progress?: (p: number) => void, signal?: AbortSignal) =>
    audio.prepareLevel('farm', false, progress, signal, undefined, quick);
  return { audio, requests, decoded, files, buffers, blocked, start };
}

void test('production Quick opens six launch sounds together then overlaps the song with shared effects', async (t) => {
  const { requests, decoded, files, start } = booked(t);
  const progress: number[] = [];
  const opening = start((p) => progress.push(p));
  const cold = requests.slice();
  await opening;
  assert.deepEqual(cold, [firstPath]);
  const takeoff = farm
    .slice(0, 6)
    .map((id) => readFileSync('public/audio/' + id + '.mp3'));
  assert.deepEqual(
    files.get(firstPath),
    Uint8Array.from(Buffer.concat(takeoff)),
  );
  assert.equal(requests[1], '/audio/farm.mp3');
  assert.equal(requests.length, 9);
  for (const path of files.keys()) assert.ok(requests.includes(path), path);
  assert.deepEqual(
    progress,
    farm.map((_, i) => (i + 1) / farm.length),
  );
  const originals = farm.map((id) =>
    signature(readFileSync('public/audio/' + id + '.mp3')),
  );
  assert.deepEqual(decoded.sort(), originals.sort());
  const transfers = requests.length;
  await start();
  assert.equal(requests.length, transfers);
  assert.equal(decoded.length, farm.length);
});

void test('a slow theme survives the first course while the rest of its band arrives', async (t) => {
  const { start, blocked, files, requests, buffers } = booked(t);
  // Prime only the synthesizer. Its work batches use real, zero-delay turns.
  await start();
  for (const id of farm) buffers.delete(id);
  requests.length = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const backing = Promise.withResolvers<Response>();
  const effects = Promise.withResolvers<Response>();
  const nextPath = Array.from(files.keys())[1];
  if (!nextPath) assert.fail('Missing second effect bank');
  blocked.set('/audio/farm.mp3', () => backing.promise);
  blocked.set(nextPath, () => effects.promise);
  const loading = start();
  await nextTurn();
  assert.ok(
    requests.includes('/audio/farm.mp3') && requests.includes(nextPath),
  );
  t.mock.timers.tick(14_000);
  effects.resolve(new Response(files.get(nextPath)));
  await nextTurn();
  t.mock.timers.tick(9_000);
  backing.resolve(new Response('song'));
  await loading;
  assert.ok(buffers.has('farm'));
});

void test('an isolated event and a music-only start never pull an effect bank', async (t) => {
  const { audio, requests, start } = booked(t);
  audio.effects = false;
  await start();
  assert.deepEqual(requests, ['/audio/farm.mp3']);
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([{ kind: 'count', time: 0, x: 1, y: 1 }], s);
  assert.deepEqual(requests, ['/audio/farm.mp3', '/audio/ui-click.mp3']);
});

void test('each bank revision names just its unchanged master packets and omits conditional cues', () => {
  const seen = new Set<string>();
  for (const { fileName, lengths, source } of media.banks) {
    assert.equal(
      fileName,
      'assets/effects-' + signature(source).slice(0, 12) + '.bin',
    );
    let offset = 0;
    for (const [id, length] of lengths) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
      assert.deepEqual(
        source.subarray(offset, offset + length),
        readFileSync('public/audio/' + id + '.mp3'),
      );
      offset += length;
    }
    assert.equal(offset, source.length);
  }
  const invariant = levelAudio('farm', false, {
    mode: 'quick',
    equipment: [],
  }).filter((id) => id !== 'farm' && id !== 'win');
  assert.deepEqual(seen, new Set(invariant));
});

void test('Back interrupts the shared opening once and a late response cannot fetch loose parts or own the retry', async (t) => {
  const { requests, blocked, decoded, start } = booked(t);
  const held = Promise.withResolvers<Response>();
  const back = new AbortController();
  let cancelled = 0;
  blocked.set(firstPath, (signal) => {
    signal?.addEventListener('abort', () => {
      cancelled++;
    });
    return held.promise;
  });
  const progress: number[] = [];
  const pending = start((p) => progress.push(p), back.signal);
  back.abort();
  blocked.clear();
  const retry = start();
  held.resolve(new Response(null, { status: 404 }));
  await Promise.all([pending, retry]);
  assert.equal(cancelled, 1);
  assert.deepEqual(progress, []);
  assert.deepEqual(requests.slice(0, 2), [firstPath, firstPath]);
  assert.equal(requests.length, 10);
  assert.equal(decoded.length, farm.length);
});

void test('missing or incomplete banks fall back once, and only the failed recording has to retry', async (t) => {
  const { requests, blocked, decoded, start, buffers } = booked(t);
  const other = media.banks[1];
  if (!other) assert.fail('No flight effects');
  const second = '/' + other.fileName;
  blocked.set(firstPath, async () => new Response(null, { status: 404 }));
  blocked.set(second, async () => new Response(new Uint8Array(32)));
  blocked.set(
    '/audio/jump.mp3',
    async () => new Response(null, { status: 404 }),
  );
  await assert.rejects(start(), /Some sounds could not load/);
  assert.equal(requests.filter((p) => p === firstPath).length, 1);
  assert.equal(requests.filter((p) => p === second).length, 1);
  assert.equal(decoded.length, farm.length - 1);
  assert.equal(buffers.has('jump'), false);
  const original = requests.length;
  blocked.clear();
  await start();
  assert.deepEqual(requests.slice(original), ['/audio/jump.mp3']);
  assert.ok(buffers.has('jump'));
});

void test('a new course adopts in-flight effects and selects its own song', async (t) => {
  const { requests, start, audio, blocked, files, buffers } = booked(t);
  const held = Promise.withResolvers<Response>();
  blocked.set(firstPath, () => held.promise);
  const old = start();
  const next = audio.prepareLevel(
    'candy',
    false,
    undefined,
    undefined,
    undefined,
    quick,
  );
  held.resolve(new Response(files.get(firstPath)));
  await Promise.all([old, next]);
  assert.equal(requests.filter((p) => p === firstPath).length, 1);
  assert.equal(requests.includes('/audio/farm.mp3'), false);
  assert.ok(buffers.has('candy'));
  assert.ok(levelAudio('candy', false, quick).every((id) => buffers.has(id)));
});
