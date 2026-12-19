import test from 'node:test';
import assert from 'node:assert/strict';
import { HorseAudio } from '../lib/game/audio';
import { createGame } from '../lib/game/game-state';

void test('failed native decoding reports a retryable course error and preserves previously decoded tracks', async (t) => {
  const audio = new HorseAudio();
  const state = createGame();
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: unknown) => {
    requests.push(String(path));
    return new Response(Uint8Array.of(requests.length));
  });
  const context = {
    state: 'running',
    decodeAudioData(
      data: ArrayBuffer,
      done: (result: object) => void,
      fail: (reason: Error) => void,
    ) {
      if (new Uint8Array(data)[0] === 1) fail(new Error('Decoder unavailable'));
      else done({ duration: 30 });
    },
    close: () => Promise.resolve(),
  };
  Object.assign(audio, { context });
  await assert.rejects(audio.prepare([], state), /try again/i);
  assert.deepEqual(requests, ['/audio/main.mp3', '/audio/farm.mp3']);
  await audio.prepare([], state);
  assert.deepEqual(requests, [
    '/audio/main.mp3',
    '/audio/farm.mp3',
    '/audio/main.mp3',
  ]);
  audio.dispose();
});

void test('recording distinguishes unsupported audio output from a native failure and can retry', () => {
  const audio = new HorseAudio();
  const context = {
    state: 'suspended',
    currentTime: 0,
    close: () => Promise.resolve(),
  };
  let outputs = 0;
  Object.assign(audio, {
    context,
    output: {
      gain: { cancelScheduledValues() {}, setValueAtTime() {} },
      connect() {
        outputs++;
      },
    },
  });
  assert.equal(audio.recordingStream(), null);
  Object.assign(context, {
    createMediaStreamDestination() {
      throw new Error('Output unavailable');
    },
  });
  assert.throws(() => audio.recordingStream(), /sound|audio/i);
  assert.equal(outputs, 0);
  const stream = { getTracks: () => [] };
  Object.assign(context, { createMediaStreamDestination: () => ({ stream }) });
  assert.equal(audio.recordingStream(), stream);
  assert.equal(audio.recordingStream(), stream);
  assert.equal(outputs, 1);
  audio.dispose();
});

void test('a browser missing a required audio node releases the incomplete context exactly once', async () => {
  const audio = new HorseAudio();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let releases = 0;
  class Incomplete {
    state = 'running';
    createGain() {
      return { gain: { value: 1 } };
    }
    async close() {
      releases++;
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    value: Incomplete,
  });
  try {
    await audio.unlock();
    assert.equal(audio.context, null);
    audio.dispose();
    assert.equal(releases, 1);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});
