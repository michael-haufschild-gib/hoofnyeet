import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { HorseAudio } from '../lib/game/audio';
import { soundPlan } from '../lib/game/audio/samples';
import type { Soundtrack } from '../lib/game/audio/music';
import { studio as liveStudio } from './support/studio';
import { prepareCues } from '../lib/game/audio/generated';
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

void test('the launch gesture starts downloads and Back can beat the first animal synthesis', async (t) => {
  const { audio, called, buffers, release } = studio(t);
  t.after(release);
  if (!audio.context) assert.fail('No studio');
  const allocations = t.mock.method(audio.context, 'createBuffer');
  const back = new AbortController();
  const opening = audio.prepareLevel('reef', false, undefined, back.signal);
  const direct = allocations.mock.callCount();
  back.abort();
  release();
  await opening;
  assert.equal(called.length, 6);
  assert.equal(direct, 0);
  assert.equal(allocations.mock.callCount(), 0);
  assert.equal(buffers.size, 0);
});

void test('overlapping requests for the same animal share the first rendered voice', async (t) => {
  const { audio } = studio(t);
  if (!audio.context) assert.fail('No studio');
  const c = audio.context;
  const allocations = t.mock.method(c, 'createBuffer');
  const voices = new Map<string, AudioBuffer>();
  const bank = () => prepareCues(c, voices, ['join-eggatha'], () => true);
  await Promise.all([bank(), bank()]);
  assert.ok(voices.has('join-eggatha'));
  assert.equal(allocations.mock.callCount(), 1);
});

void test('a local cue failure releases six occupied slots before Retry can reuse them', async (t) => {
  const { audio, called, signals, buffers, release } = studio(t);
  t.after(release);
  if (!audio.context) assert.fail('No studio');
  t.mock.method(
    audio.context,
    'createBuffer',
    () => {
      throw new RangeError('No room for the first visitor');
    },
    { times: 1 },
  );
  const launch = new AbortController();
  await assert.rejects(
    audio.prepareLevel('farm', false, undefined, launch.signal),
    /No room/,
  );
  launch.abort();
  assert.deepEqual(
    signals.map((signal) => signal?.aborted),
    Array(6).fill(true),
  );
  const retry = audio.prepareLevel('farm', false);
  assert.deepEqual(called.slice(6, 12), called.slice(0, 6));
  release();
  await retry;
  assert.ok(levelAudio('farm', false).every((key) => buffers.has(key)));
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

void test('a failed live arrangement uses its standby and the next attempt can rehearse again', async (t) => {
  const { audio, context } = await liveStudio();
  t.after(() => audio.dispose());
  const { soundtrack } = audio as unknown as { soundtrack: Soundtrack };
  t.mock.method(
    context,
    'createBuffer',
    () => {
      throw new TypeError('Device changing');
    },
    { times: 1 },
  );
  const backup: string[] = [];
  const { prepare } = soundPlan('reef', ['afterlife'], soundtrack);
  await prepare(
    {
      active: () => true,
      progress: () => {},
      load: async (id) => {
        backup.push(id);
        return true;
      },
    },
    () => {},
  );
  assert.deepEqual(backup, ['afterlife']);
  await soundtrack.prepare('reef');
  assert.ok(soundtrack.hasScore('reef'));
});
