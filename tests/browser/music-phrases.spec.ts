import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

test.use({ preload: false });

async function soundtrack(page: Page) {
  await page.goto('/audio/manifest.json');
  return page.evaluateHandle(async () => {
    const musicPath = '/lib/game/audio/music.ts';
    const statePath = '/lib/game/game-state.ts';
    const { Soundtrack }: typeof import('../../lib/game/audio/music') =
      await import(musicPath);
    const { createGame }: typeof import('../../lib/game/game-state') =
      await import(statePath);
    return { Soundtrack, createGame };
  });
}

test('recorded songs open on a full beat and loop without silent bars or a click', async ({
  page,
}) => {
  const audio = await soundtrack(page);
  const scores = await audio.evaluate(async ({ Soundtrack, createGame }) => {
    const sampleRate = 22050;
    function level(pcm: Float32Array, from: number, to: number) {
      const window = pcm.subarray(from, to);
      const mean = window.reduce((sum, n) => sum + n * n, 0) / window.length;
      return 10 * Math.log10(mean);
    }
    // Two 250 Hz high passes expose an entrance carried by bass alone.
    function presence(pcm: Float32Array) {
      let slow = 0,
        low = 0,
        energy = 0;
      const k = (2 * Math.PI * 250) / sampleRate;
      for (const value of pcm.subarray(0, sampleRate)) {
        slow += k * (value - slow);
        low += k * (value - slow - low);
        energy += (value - slow - low) ** 2;
      }
      return 10 * Math.log10(energy / sampleRate);
    }
    async function render(
      world: 'farm' | 'office' | 'moon' | 'afterlife' | 'candy' | 'carnival',
      boss = false,
      title = false,
    ) {
      const state = createGame();
      state.world = world;
      state.boss = boss;
      state.phase = title ? 'title' : 'countdown';
      state.filmTime = 0;
      const context = new OfflineAudioContext(
        2,
        sampleRate * (title ? 46 : 31),
        sampleRate,
      );
      const bus = context.createGain();
      bus.connect(context.destination);
      const newSource = context.createBufferSource.bind(context);
      const voices: AudioBufferSourceNode[] = [];
      let entry = 0;
      context.createBufferSource = () => {
        const part = newSource();
        const start = part.start.bind(part);
        part.start = (at, offset = 0, duration) => {
          entry = offset;
          start(at, offset, duration);
        };
        voices.push(part);
        return part;
      };
      let id = '';
      const ready = Promise.withResolvers<AudioBuffer>();
      const music = new Soundtrack(
        context as unknown as AudioContext,
        bus,
        (key) => {
          id = key;
          return ready.promise;
        },
      );
      music.tick(state);
      const file = await fetch('/audio/' + id + '.mp3');
      const clip = await context.decodeAudioData(await file.arrayBuffer());
      ready.resolve(clip);
      await ready.promise;
      const result = await context.startRendering();
      const source = voices[0];
      if (!source?.loop || voices.length !== 1)
        throw Error('Expected one native loop for ' + id);
      const end = source.loopEnd || clip.duration;
      const join = Math.round((end - entry) * sampleRate);
      const period = Math.round((end - source.loopStart) * sampleRate);
      const pcm = result.getChannelData(0);
      const window = sampleRate / 5;
      let quietest = 0;
      for (let i = 0; i < period; i += window)
        quietest = Math.min(quietest, level(pcm, i, i + window));
      const step = (audio: Float32Array) =>
        Math.abs((audio[join] ?? 0) - (audio[join - 1] ?? 0));
      const seam = Math.max(step(pcm), step(result.getChannelData(1)));
      music.dispose();
      return {
        id,
        opening: level(pcm, 0, sampleRate / 10),
        firstSecond: level(pcm, 0, sampleRate),
        presence: presence(pcm),
        quietest,
        seam,
      };
    }
    const results = [await render('farm', false, true)];
    for (const world of [
      'farm',
      'candy',
      'carnival',
      'office',
      'moon',
      'afterlife',
    ] as const)
      results.push(await render(world));
    for (const world of ['farm', 'office', 'moon'] as const)
      results.push(await render(world, true));
    return results;
  });
  for (const song of scores) {
    expect.soft(song.opening, song.id).toBeGreaterThan(-24);
    expect.soft(song.firstSecond, song.id).toBeGreaterThan(-25);
    expect.soft(song.presence, song.id).toBeGreaterThan(-36);
    expect.soft(song.quietest, song.id).toBeGreaterThan(-48);
    expect.soft(song.seam, song.id).toBeLessThan(0.015);
  }
});

test('a late half-speed Farm replay follows film across the same twelve-bar join as live play', async ({
  page,
}) => {
  const audio = await soundtrack(page);
  const error = await audio.evaluate(async ({ Soundtrack, createGame }) => {
    const hz = 24000;
    const loader = new OfflineAudioContext(2, hz, hz);
    const file = await fetch('/audio/farm.mp3');
    const clip = await loader.decodeAudioData(await file.arrayBuffer());
    async function render(seconds: number, position: number, rate: number) {
      const context = new OfflineAudioContext(2, seconds * hz, hz);
      const bus = context.createGain();
      bus.connect(context.destination);
      const ready = Promise.withResolvers<AudioBuffer>();
      const music = new Soundtrack(
        context as unknown as AudioContext,
        bus,
        () => ready.promise,
      );
      const state = createGame();
      state.phase = 'runup';
      state.filmTime = 0;
      state.sceneTime = 71;
      music.seek(rate);
      music.tick(state);
      state.time = position;
      music.tick(state);
      ready.resolve(clip);
      await ready.promise;
      const recording = await context.startRendering();
      music.dispose();
      return recording.getChannelData(0);
    }
    // Twelve bars at 144 BPM last 20 seconds. Start the replay a quarter
    // second before the third return. Compare both sides after entrance.
    const direct = await render(21, 0, 1);
    const replay = await render(1, 59.75, 0.5);
    let delta = 0,
      signal = 0;
    for (let i = hz / 10; i < hz; i += 2) {
      const expected = direct[19.75 * hz + i / 2] ?? 0;
      delta += (expected - (replay[i] ?? 0)) ** 2;
      signal += expected ** 2;
    }
    return delta / signal;
  });
  expect(error).toBeLessThan(0.01);
});
