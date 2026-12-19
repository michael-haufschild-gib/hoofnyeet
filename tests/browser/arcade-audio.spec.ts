import { test, expect } from './fixtures';
import { soundLevels } from './audio-meter';
import type { HorseAudio } from '../../lib/game/audio';

type Probe = {
  voices: Map<AudioBufferSourceNode, { priority: number }>;
  buffers: Map<string, AudioBuffer>;
};

test('the recording mix caches arcade sounds, caps voices and never connects to speakers', async ({
  page,
}) => {
  const fetched: string[] = [];
  page.on('request', (request) => {
    if (
      /\/audio\/(?:foley-|join-|go-|stampede|whoop|bounce|fumble|bloop)/.test(
        request.url(),
      )
    )
      fetched.push(request.url());
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const levels = await soundLevels(page);
  const report = await levels.evaluate(async (read) => {
    const path = '/lib/game/audio.ts';
    const { HorseAudio: Audio } = await import(path);
    const audio = new Audio({ monitor: false }) as HorseAudio;
    const probe = audio as unknown as Probe;
    const connect = Reflect.get(
      AudioNode.prototype,
      'connect',
    ) as AudioNode['connect'];
    let speakers = 0;
    Object.defineProperty(AudioNode.prototype, 'connect', {
      configurable: true,
      value: function (
        this: AudioNode,
        destination: AudioNode | AudioParam,
        ...ports: number[]
      ) {
        if (destination instanceof AudioDestinationNode) speakers++;
        return Reflect.apply(connect, this, [destination, ...ports]);
      },
    });
    const cue = (sound: string, id?: string) =>
      audio.event({ kind: 'ring', sound, id, value: 6, x: 0, y: 0 });
    try {
      const unlocking = audio.unlock();
      const immediate = audio.context !== null;
      await unlocking;
      const stream = audio.recordingStream();
      const track = stream?.getAudioTracks()[0];
      const live =
        typeof audio.context?.createMediaStreamDestination !== 'function' ||
        (track?.readyState === 'live' && stream === audio.recordingStream());
      cue('join-flaps', 'once');
      cue('join-flaps', 'once');
      cue('join-flaps', 'again');
      const catches = [...probe.voices.keys()];
      const cached =
        catches.length === 2 &&
        catches.every(
          (voice) =>
            voice.buffer === probe.buffers.get('join-flaps') &&
            voice.playbackRate.value === 2,
        );
      audio.reset();
      for (let n = 0; n < 12; n++) cue('fumble');
      cue('go-honcho');
      cue('stampede');
      cue('bloop');
      const voices = [...probe.voices.keys()];
      const audible = (key: string) =>
        voices.some((voice) => voice.buffer === probe.buffers.get(key));
      const winners = ['go-honcho', 'stampede', 'bloop'].map(audible);
      audio.reset();
      audio.effects = false;
      cue('whoop');
      const context = audio.context!;
      const [, effects] = await read(audio);
      const muted = probe.voices.size === 0 && effects === 0;
      audio.effects = true;
      cue('whoop');
      const resumed = probe.voices.size;
      const closed = new Promise<void>((resolve) => {
        context.addEventListener('statechange', () => {
          if (context.state === 'closed') resolve();
        });
      });
      audio.dispose();
      await closed;
      return {
        immediate,
        speakers,
        live,
        cached,
        winners,
        muted,
        resumed,
        count: voices.length,
        ended: !track || track.readyState === 'ended',
        released: probe.voices.size === 0 && probe.buffers.size === 0,
      };
    } finally {
      Object.defineProperty(AudioNode.prototype, 'connect', {
        configurable: true,
        value: connect,
      });
      if (audio.context) audio.dispose();
    }
  });
  expect(report).toEqual({
    immediate: true,
    speakers: 0,
    live: true,
    cached: true,
    winners: [true, true, false],
    muted: true,
    resumed: 1,
    count: 10,
    ended: true,
    released: true,
  });
  expect(fetched).toEqual([]);
});

test('a prefixed audio context and callback-only decoder can prepare a recorded incident', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const report = await page.evaluate(async () => {
    const audioPath = '/lib/game/audio.ts',
      simulationPath = '/lib/game/simulation.ts';
    const { HorseAudio: Audio } = await import(audioPath);
    const { createGame } = await import(simulationPath);
    const native = window.AudioContext;
    Object.defineProperty(window, 'webkitAudioContext', {
      configurable: true,
      value: native,
    });
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: undefined,
    });
    const audio = new Audio({ monitor: false }) as HorseAudio;
    try {
      await audio.unlock();
      const c = audio.context!;
      const decode = c.decodeAudioData.bind(c);
      let callbacks = 0;
      Object.defineProperty(c, 'decodeAudioData', {
        value(
          bytes: ArrayBuffer,
          success: DecodeSuccessCallback,
          failure: DecodeErrorCallback,
        ) {
          void decode(
            bytes,
            (buffer) => {
              callbacks++;
              success(buffer);
            },
            failure,
          );
        },
      });
      const events = [
        'go-quack',
        'join-flaps',
        'bloop',
        'foley-thunder',
        'foley-tenor',
      ].map((sound) => ({
        kind: 'ring' as const,
        x: 0,
        y: 0,
        sound,
      }));
      await audio.prepare(events, createGame());
      const probe = audio as unknown as Probe;
      for (const e of events) audio.event(e);
      return {
        callbacks,
        keys: [...probe.buffers.keys()].sort(),
        voices: probe.voices.size,
      };
    } finally {
      audio.dispose();
    }
  });
  expect(report.callbacks).toBe(2);
  expect(report.keys).toEqual([
    'bloop',
    'farm',
    'foley-tenor',
    'foley-thunder',
    'go-quack',
    'join-flaps',
    'main',
  ]);
  expect(report.voices).toBe(5);
});
