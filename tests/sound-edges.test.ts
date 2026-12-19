import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeSample } from '../lib/game/audio/graph';
import { studio } from './support/studio';
import { createGame } from '../lib/game/game-state';
import { backingPhrase } from '../lib/game/audio/phrases';

function checkRelease(
  source: Awaited<ReturnType<typeof studio>>['context']['starts'][number],
  now: number,
) {
  assert.ok(source.stopAt > now && source.stopAt <= now + 0.015);
  assert.equal(source.output?.gain.value, 0);
  assert.equal(source.output?.gain.ramps.at(-1)?.time, source.stopAt);
}

void test('a decoded strike starts and finishes at zero on both channels without clipping its first hit', async () => {
  const { audio, context } = await studio();
  const hz = 48000;
  const left = new Float32Array(hz / 10).fill(0.5);
  const right = new Float32Array(hz / 10).fill(-0.5);
  const raw = {
    numberOfChannels: 2,
    sampleRate: hz,
    duration: left.length / hz,
    getChannelData: (channel: number) => (channel ? right : left),
  };
  Object.assign(context, { decodeAudioData: async () => raw });
  if (!audio.context) assert.fail('Missing audio context');
  await decodeSample(audio.context, new ArrayBuffer(1), 'main');
  assert.equal(left[0], 0.5, 'the music owns its own loop points');
  await decodeSample(audio.context, new ArrayBuffer(1), 'hen-riot');
  for (const samples of [left, right]) {
    assert.equal(Math.abs(samples[0] ?? 1), 0);
    assert.equal(Math.abs(samples.at(-1) ?? 1), 0);
    assert.equal(Math.abs(samples[96] ?? 0), 0.5);
    assert.equal(Math.abs(samples.at(-480) ?? 0), 0.5);
    let step = 0;
    for (let i = 1; i < samples.length; i++)
      step = Math.max(
        step,
        Math.abs((samples[i] ?? 0) - (samples[i - 1] ?? 0)),
      );
    assert.ok(step < 0.02, 'avoid a jump to or from full power');
  }
  audio.dispose();
});

void test('a judge, rebound and splat fade at the original cut with or without decoder padding', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  if (!audio.context) assert.fail('Missing audio context');
  // Native decoders can include the 576-sample encoder delay. Two recordings
  // also have silence after the original take, inside their MP3 trim points.
  // Each row gives the source Hz, packet frames, print seconds and take seconds.
  for (const [id, rate, frames, duration, cut] of [
    ['hen-riot', 22050, 33408, 1.44, 1.44],
    ['rebound', 44100, 34560, 0.75, 0.72],
    ['splat', 44100, 41472, 0.9, 0.88],
  ] as const) {
    const file = readFileSync('public/audio/' + id + '.mp3');
    for (const hz of [22050, 44100, 48000]) {
      for (const padded of [true, false]) {
        const delay = padded ? 576 / rate : 0;
        const length = Math.round((padded ? frames / rate : duration) * hz);
        const frame = (time: number) => Math.round((delay + time) * hz);
        const sample = context.createBuffer(1, length, hz);
        const pcm = sample.getChannelData();
        pcm.fill(0.01);
        pcm.fill(0.6, frame(0), frame(cut));
        Object.assign(context, {
          decodeAudioData: async (bytes: ArrayBuffer) => {
            structuredClone(bytes, { transfer: [bytes] });
            return sample;
          },
        });
        const decoded = await decodeSample(
          audio.context,
          Uint8Array.from(file).buffer,
          id,
        );
        assert.equal(decoded.length, length);
        assert.ok(
          pcm.subarray(0, frame(0) + 1).every((v) => v === 0),
          'encoder delay',
        );
        assert.ok(
          pcm.subarray(frame(cut) - 1).every((v) => v === 0),
          'tail at ' + cut,
        );
        assert.ok((pcm[frame(0.002)] ?? 0) > 0.59);
        assert.ok((pcm[frame(cut - 0.009)] ?? 0) > 0.59);
        const near = pcm[frame(cut - 0.004)] ?? 0;
        assert.ok(near > 0.25 && near < 0.35, 'sustained release ' + near);
      }
    }
  }
});

void test('a replacement take keeps its own tail even at the same duration', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  if (!audio.context) assert.fail('Missing audio context');
  const print = readFileSync('public/audio/rebound.mp3');
  const other = Buffer.from(print);
  other.writeUInt16BE(0, other.indexOf('Lavc') + 32);
  for (const [id, file, length] of [
    ['rebound', other, 36000],
    ['rebound', Buffer.alloc(1), 36000],
    ['rebound', print, 43200],
    ['splat', print, 36000],
  ] as const) {
    const sample = context.createBuffer(1, length, 48000);
    const pcm = sample.getChannelData().fill(0.5);
    Object.assign(context, { decodeAudioData: async () => sample });
    await decodeSample(audio.context, Uint8Array.from(file).buffer, id);
    assert.equal(pcm[34560], 0.5, 'still sounding through 720 ms');
    assert.equal(pcm.at(-480), 0.5);
    assert.equal(pcm.at(-1), 0);
  }
});

void test('an audible effect vacates its slot immediately but stays connected until its release ends', async () => {
  const { audio, context } = await studio();
  const sample = context.createBuffer(1, 48000, 48000);
  sample.getChannelData().fill(0.7);
  Object.assign(audio, {
    buffers: new Map([
      ['blood-bag', sample],
      ['nuclear', sample],
    ]),
  });
  const hit = (sound: string) =>
    audio.event({ kind: 'crunch', sound, x: 1, y: 2 });
  for (let i = 0; i < 10; i++) hit('blood-bag');
  const oldest = context.starts[0];
  const level = oldest?.output;
  assert.ok(oldest && level?.output);
  context.currentTime += 0.031;
  hit('nuclear');
  assert.equal(
    context.starts.length,
    11,
    'admit the incoming attack in the same turn',
  );
  checkRelease(oldest, context.currentTime);
  assert.equal(oldest.output, level);
  const end = oldest.stopAt;
  context.currentTime += 0.002;
  audio.reset();
  assert.equal(oldest.stopAt, end, 'reset never reschedules a retiring effect');
  for (const source of context.starts) {
    checkRelease(source, context.currentTime);
    if (!source.onended) assert.fail('Release lost the cleanup callback');
    source.onended();
    assert.equal(source.output, undefined);
  }
  assert.equal(level.output, undefined);
  audio.dispose();
});

void test('replacing a pluck or silencing the title fades every sounding part to zero', async () => {
  const { audio, context } = await studio();
  audio.effects = false;
  audio.titleBoop();
  await Promise.resolve();
  context.currentTime += 0.065;
  audio.titleBoop();
  context.currentTime += 0.055;
  audio.titleBoop();
  const first = context.starts[0];
  assert.ok(first?.output);
  checkRelease(first, context.currentTime);
  const oldest = first.stopAt;
  context.currentTime += 0.003;
  audio.music = false;
  for (const source of context.starts)
    checkRelease(source, context.currentTime);
  assert.equal(first.stopAt, oldest);
  audio.dispose();
});

void test('scrubbing twice in a crossfade shortens the old release without disconnecting it', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  audio.tick(s);
  context.currentTime += 0.2;
  s.phase = 'landing';
  audio.tick(s);
  const oldest = context.starts[0];
  if (!oldest) assert.fail('No band started');
  const long = oldest.stopAt;
  context.currentTime += 0.025;
  audio.seekMusic(0.7);
  audio.tick(s);
  assert.ok(oldest.stopAt > context.currentTime && oldest.stopAt < long);
  assert.equal(oldest.output?.gain.value, 0);
  audio.dispose();
});

void test('the full Carnival waltz meets silence at both ends exactly once per decode', async () => {
  const { audio } = await studio();
  if (!audio.context) assert.fail('Missing audio context');
  const raw = audio.context.createBuffer(1, 48000, 48000);
  raw.getChannelData(0).fill(0.25);
  const loop = backingPhrase('carnival', raw);
  assert.deepEqual(loop, { start: 0, end: 1 });
  const data = raw.getChannelData(0);
  assert.equal(data[0], 0);
  assert.equal(data.at(-1), 0);
  assert.equal(data[48], 0.25);
  assert.equal(data.at(-49), 0.25);
  const half = data[24];
  assert.ok(half && half < 0.25);
  assert.equal(loop, backingPhrase('carnival', raw));
  assert.equal(data[24], half);
  audio.dispose();
});
