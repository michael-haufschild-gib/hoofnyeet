import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { casting } from '../lib/game/acts/casting';
import { actsFor } from '../lib/game/special/bank';
import { bootSounds } from '../lib/game/catalogue/shoes/footwear';
import { levelAudio } from '../lib/game/catalogue/audio-assets';
import { createGame } from '../lib/game/game-state';
import { media, quick, signature, booked } from './support/audio/production';

const farm = levelAudio('farm', false, quick);
const opening = media.banks[0];
if (!opening) throw new Error('Missing launch bank');
const firstPath = '/' + opening.fileName;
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
  for (const { fileName } of media.banks)
    assert.ok(requests.includes('/' + fileName), fileName);
  for (const { fileName } of media.stunts)
    assert.ok(!requests.includes('/' + fileName), fileName);
  assert.deepEqual(
    progress,
    farm.map((_, i) => (i + 1) / farm.length),
  );
  const originals = farm.map((id) =>
    signature(readFileSync('public/audio/' + id + '.mp3')),
  );
  assert.deepEqual(decoded.sort(), originals.sort());
  const bytes = requests.reduce(
    (n, path) =>
      n +
      (
        files.get(path) ??
        media.prints.get(path)?.source ??
        readFileSync('public' + path)
      ).length,
    0,
  );
  assert.ok(bytes < 820 * 1024, 'Quick + Spring + the production farm loop');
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

void test('the first round adds two stunt transfers, then only the next trio and its footsteps', async (t) => {
  const { audio, requests, buffers, start } = booked(t);
  const transfers = () => requests.filter((path) => path.endsWith('.bin'));
  await start();
  requests.length = 0;
  await audio.prepareComedy(11);
  assert.equal(transfers().length, 2);
  assert.deepEqual(
    requests.filter((path) => path.includes('special-')),
    [],
  );
  for (const id of [...actsFor('farm'), ...bootSounds('farm')])
    assert.ok(buffers.has(id), id);
  requests.length = 0;
  await audio.prepareComedy(11);
  assert.equal(requests.length, 0);
  buffers.delete('special-01');
  await audio.prepareComedy(11);
  assert.deepEqual(requests, ['/audio/special-01.mp3']);
  await audio.prepareLevel(
    'moon',
    false,
    undefined,
    undefined,
    undefined,
    quick,
  );
  requests.length = 0;
  await audio.prepareComedy(11);
  assert.equal(transfers().length, 1);
  for (const id of [...actsFor('moon'), ...bootSounds('moon')])
    assert.ok(buffers.has(id), id);
});

void test(
  'a stalled encore never gates a launch or evicts its shoe and injury from the mix',
  { timeout: 10000 },
  async (t) => {
    const { audio, buffers, requests, blocked, files } = booked(t);
    const encore = media.stunts[0];
    if (!encore) assert.fail('Missing encore');
    const url = '/' + encore.fileName;
    const held = Promise.withResolvers<Response>();
    let progress = 0,
      beganAt = 0;
    blocked.set(url, () => {
      beganAt = progress;
      return held.promise;
    });
    const booking = t.mock.method(audio, 'prepareComedy');
    const bill = { ...casting(117, 0, 11), wipeout: 'pilot' as const };
    await audio.prepareLevel(
      'farm',
      false,
      (p) => {
        progress = p;
      },
      undefined,
      bill,
      quick,
      11,
    );
    assert.equal(progress, 1);
    assert.ok(beganAt > 0.5 && beganAt < 1, String(beganAt));
    assert.equal(booking.mock.callCount(), 1);
    assert.equal(buffers.has('special-55'), false);
    held.resolve(new Response(files.get(url)));
    await booking.mock.calls[0]?.result;
    assert.equal(requests.filter((p) => p === url).length, 1);
    for (const id of [
      ...actsFor('farm'),
      ...bootSounds('farm'),
      'wipeout-pilot',
      'recoil-pilot',
      'belch-pilot',
    ])
      assert.ok(buffers.has(id), id);
    const transfers = requests.length;
    await audio.prepareComedy(11);
    assert.equal(requests.length, transfers);
  },
);

void test('a cancelled start cannot book its extra stunt banks', async (t) => {
  const { audio, blocked, start } = booked(t);
  const booking = t.mock.method(audio, 'prepareComedy');
  const back = new AbortController();
  const delayed = Promise.withResolvers<Response>();
  blocked.set(firstPath, () => delayed.promise);
  const previous = audio.prepareLevel(
    'farm',
    false,
    undefined,
    back.signal,
    undefined,
    quick,
    11,
  );
  back.abort();
  delayed.resolve(new Response('discard'));
  await previous;
  await start();
  assert.equal(booking.mock.callCount(), 0);
});
