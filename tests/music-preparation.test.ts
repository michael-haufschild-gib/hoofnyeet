import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { HorseAudio } from '../lib/game/audio';
import { createGame } from '../lib/game/game-state';
import { levelAudio } from '../lib/game/catalogue/audio-assets';

function studio(t: TestContext, waitFor?: string) {
  const audio = new HorseAudio();
  const called: string[] = [];
  const started = Promise.withResolvers<void>();
  const late = Promise.withResolvers<Response>();
  const signals: Array<AbortSignal | null | undefined> = [];
  const response = () => new Response(Uint8Array.of(12));
  const buffers = new Map<string, unknown>();
  const context = {
    state: 'running',
    decodeAudioData: async () => ({ duration: 30 }),
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    close: async () => {},
  };
  Object.assign(audio, { context, buffers });
  t.after(() => audio.dispose());
  t.mock.method(
    globalThis,
    'fetch',
    async (path: unknown, options?: RequestInit) => {
      const id = String(path).replace('/audio/', '').replace('.mp3', '');
      called.push(id);
      const held = waitFor
        ? id === waitFor && !signals.length
        : called.length <= 6;
      if (!held) return response();
      signals.push(options?.signal);
      started.resolve();
      return late.promise;
    },
  );
  return {
    audio,
    called,
    started: started.promise,
    buffers,
    signals,
    release: () => late.resolve(response()),
  };
}

void test('a late farm song cannot evict a Moon boss or repopulate the course cache', async (t) => {
  const { audio, called, started, buffers, release } = studio(t, 'farm');
  const previous = audio.prepareLevel('farm', false);
  await started;
  await audio.prepareLevel('moon', true);
  release();
  await previous;
  assert.equal(buffers.has('moon'), false);
  assert.ok(buffers.has('boss-act3'));
  assert.equal(buffers.has('farm'), false);
  const count = called.length;
  await audio.prepareLevel('moon', true);
  assert.equal(called.length, count, 'all current samples are resident');
});

void test('a stale level cannot remove a clip track when its final decoder finishes', async (t) => {
  const { audio, started, buffers, release } = studio(t, 'boss-act3');
  const previous = audio.prepareLevel('moon', true);
  await started;
  const clip = createGame();
  clip.world = 'office';
  await audio.prepare([], clip);
  release();
  await previous;
  assert.ok(buffers.has('office'));
  assert.equal(buffers.has('moon'), false);
  assert.equal(buffers.has('boss-act3'), false);
});

void test('Back releases in-flight requests immediately, drops queued work and preserves a replacement', async (t) => {
  const { audio, called, signals, release, started, buffers } = studio(t);
  const back = new AbortController();
  const updates: number[] = [];
  const pending = audio.prepareLevel(
    'office',
    false,
    (p) => updates.push(p),
    back.signal,
  );
  await started;
  back.abort();
  const retry = audio.prepareLevel('farm', false);
  const cancelled = signals.map((s) => s?.aborted);
  await nextTurn();
  release();
  await Promise.all([pending, retry]);
  assert.deepEqual(cancelled, Array(6).fill(true));
  assert.deepEqual(updates, []);
  assert.equal(called.includes('office'), false);
  const files = levelAudio('farm', false);
  assert.deepEqual(called.slice(6).sort(), files.sort());
  assert.ok(files.every((id) => buffers.has(id)));
});

void test('an already closed loader never starts a sound or publishes progress', async (t) => {
  const { audio, called, release, buffers } = studio(t);
  release();
  const back = new AbortController();
  back.abort();
  let updates = 0;
  await audio.prepareLevel('candy', false, () => updates++, back.signal);
  assert.equal(called.length, 0);
  assert.equal(buffers.size, 0);
  assert.equal(updates, 0);
});

void test('a cut starting between gallop taps has its hoof sound before playback', async (t) => {
  const { audio, called, buffers } = studio(t, 'moon');
  const s = createGame();
  s.phase = 'runup';
  await audio.prepare([], s);
  assert.equal(called.filter((id) => id === 'gallop').length, 1);
  assert.equal(buffers.has('gallop'), true);
});

void test('actual gameplay clips prepare only audible backing music, preserving title recordings', async (t) => {
  const { audio, called, buffers } = studio(t, 'never');
  const clip = createGame();
  clip.phase = 'flight';
  clip.world = 'moon';
  clip.boss = true;
  await audio.prepare([], clip);
  assert.deepEqual(called, ['boss-act3']);
  clip.boss = false;
  clip.phase = 'runup';
  await audio.prepare([], clip);
  assert.deepEqual(called, ['boss-act3', 'moon', 'gallop']);
  assert.equal(buffers.has('boss-act3'), false);
  clip.phase = 'title';
  await audio.prepare([], clip);
  assert.deepEqual(called, ['boss-act3', 'moon', 'gallop', 'main']);
});
