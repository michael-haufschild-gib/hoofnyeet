import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { AudioId } from '../lib/game/catalogue/audio-assets';
import { recordings } from '../lib/game/audio/recordings';
import { studio } from './support/studio';

const cues = ['boing', 'giblet-burp', 'farm'] as const;
const download = async (path: string) =>
  Uint8Array.from(readFileSync('public' + path)).buffer;

async function device(
  t: TestContext,
  setup: () => void,
  decode: () => Promise<void>,
) {
  const { audio, context } = await studio();
  const live = audio.context ?? assert.fail('No hardware decoder');
  const taken: number[] = [];
  const attempts: number[] = [];
  function take(data: ArrayBuffer, rate: number) {
    taken.push(data.byteLength);
    attempts.push(rate);
    structuredClone(data, { transfer: [data] });
    return context.createBuffer(1, 4400, rate);
  }
  Object.assign(context, {
    decodeAudioData: async (data: ArrayBuffer) =>
      take(data, context.sampleRate),
  });
  class Compact {
    readonly rate: number;
    constructor(_channels: number, _frames: number, rate: number) {
      this.rate = rate;
      setup();
    }
    async decodeAudioData(data: ArrayBuffer) {
      const clip = take(data, this.rate);
      await decode();
      return clip;
    }
  }
  const key = 'OfflineAudioContext';
  const original = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: Compact,
  });
  t.after(() => {
    audio.dispose();
    if (original) Object.defineProperty(globalThis, key, original);
    else Reflect.deleteProperty(globalThis, key);
  });
  const load = recordings(download, cues);
  const start = (id: AudioId, owner = new AbortController()) =>
    load(live, id, owner.signal);
  return { start, taken, attempts };
}

void test('a single offline decoder retains both small effects while the song stays at device rate', async (t) => {
  const open = t.mock.fn();
  const { start, attempts } = await device(t, open, async () => {});
  for (const id of cues) await start(id);
  assert.equal(open.mock.callCount(), 1);
  assert.deepEqual(attempts, [22050, 22050, 48000]);
});

void test('a device that declines an extra context keeps the original mixer for the whole bank', async (t) => {
  const decline = t.mock.fn(() => {
    throw new Error('Cannot create context');
  });
  const { start, attempts } = await device(t, decline, async () => {});
  for (const id of cues) await start(id);
  assert.equal(decline.mock.callCount(), 1);
  assert.deepEqual(attempts, [48000, 48000, 48000]);
});

void test('if a compact decoder takes the bytes then fails, the original is still available to retry live', async (t) => {
  const { start, attempts, taken } = await device(
    t,
    () => {},
    async () => {
      throw new Error('Unsupported format');
    },
  );
  for (const id of cues) await start(id);
  assert.deepEqual(attempts, [22050, 48000, 48000, 48000]);
  assert.equal(taken[0], readFileSync('public/audio/boing.mp3').length);
  assert.equal(taken[1], taken[0]);
});

void test('cancelling preparation while a decoder is pending never starts a second decode', async (t) => {
  const held = Promise.withResolvers<void>();
  const { start, attempts } = await device(
    t,
    () => {},
    () => held.promise,
  );
  const owner = new AbortController();
  const pending = start('giblet-burp', owner);
  await nextTurn();
  owner.abort();
  held.reject(new Error('Gone'));
  await assert.rejects(pending, { name: 'AbortError' });
  await nextTurn();
  assert.deepEqual(attempts, [22050]);
});
