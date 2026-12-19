import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { boostSpan } from '../lib/game/catalogue/encores/banking';
import { HorseAudio } from '../lib/game/audio';
import { decodeSample } from '../lib/game/audio/graph';
import {
  renderArcade,
  ARCADE_SAMPLE_RATE,
  ARCADE_AUDIO,
} from '../lib/game/audio/arcade';
import { eventAudio, levelAudio } from '../lib/game/catalogue/audio-assets';
import frames from '../lib/game/art/crew-frames.json';

const creatures = Object.keys(frames);
const cues = [
  ...creatures.flatMap((id) => ['join-' + id, 'go-' + id]),
  'stampede',
  'pig-turbo',
  'whoop',
  'bounce',
  'fumble',
  'stomp',
  'wallop',
  'bloop',
];
const cue = (sound: string, value?: number) => ({
  kind: 'ring' as const,
  sound,
  value,
  x: 0,
  y: 0,
});

// Real HorseAudio routing with only the native audio nodes replaced.
function stage() {
  const starts: { buffer: AudioBuffer; rate: number }[] = [];
  const audio = new HorseAudio();
  const context = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    createBuffer(channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        duration: length / sampleRate,
        sampleRate,
        getChannelData: () => data,
      };
    },
    createBufferSource() {
      return {
        buffer: null as AudioBuffer | null,
        playbackRate: { value: 1 },
        connect() {},
        start() {
          starts.push({ buffer: this.buffer!, rate: this.playbackRate.value });
        },
        stop() {},
        disconnect() {},
      };
    },
    createGain() {
      return {
        gain: {
          value: 1,
          cancelScheduledValues() {},
          setValueAtTime() {},
          setTargetAtTime() {},
          linearRampToValueAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    },
  };
  Object.assign(audio, { context, effectGain: context.createGain() });
  return { audio, starts, context };
}

void test('one warm snort follows the engine clock for every size of boost', () => {
  const { audio, starts } = stage();
  const costs = [500, 1500, 7000, 27000, 31500];
  for (const points of costs)
    audio.event({ ...cue('pig-turbo', points), kind: 'crunch' });
  assert.equal(starts.length, costs.length);
  assert.equal(new Set(starts.map((s) => s.buffer)).size, 1);
  for (const [i, { rate, buffer }] of starts.entries()) {
    const samples = buffer.getChannelData(0);
    assert.ok(
      Math.abs(
        samples.length / ARCADE_SAMPLE_RATE / rate - boostSpan(costs[i] ?? 0),
      ) < 0.002,
    );
    let slope = 0,
      total = 0,
      last = 0;
    for (const v of samples) {
      slope += (v - last) ** 2;
      total += v * v;
      last = v;
    }
    assert.ok(
      slope / total < 0.05,
      'excessive high frequencies in the thruster',
    );
  }
});

void test('six catches climb a major pentatonic octave using one reusable buffer', () => {
  const { audio, starts } = stage();
  for (let n = 1; n <= 6; n++) audio.event(cue('join-eggatha', n));
  assert.equal(starts.length, 6);
  assert.deepEqual(
    starts.map(({ rate }) => Math.round(12 * Math.log2(rate))),
    [0, 2, 4, 7, 9, 12],
  );
  assert.equal(new Set(starts.map(({ buffer }) => buffer)).size, 1);
  for (const n of [0, -1, NaN, 400]) audio.event(cue('join-eggatha', n));
  assert.deepEqual(
    starts.slice(6).map(({ rate }) => rate),
    [1, 1, 1, 2],
  );
});

void test('arcade sounds never enter the MP3 manifest or replace legacy bounce aliases', () => {
  const { audio, starts, context } = stage();
  const files = new Set<string>(levelAudio('farm', true));
  for (const sound of cues) {
    assert.deepEqual(eventAudio(cue(sound)), []);
    assert.equal(files.has(sound), false);
    audio.event({ ...cue(sound), id: sound });
    audio.event({ ...cue(sound), id: sound });
    audio.reset();
  }
  assert.equal(starts.length, cues.length);
  assert.deepEqual(eventAudio({ kind: 'bounce', x: 0, y: 0 }), ['boing']);
  audio.event(cue('go-missing'));
  audio.event(cue('constructor'));
  audio.effects = false;
  audio.event(cue('go-honcho'));
  audio.effects = true;
  context.state = 'suspended';
  audio.event(cue('stampede'));
  assert.equal(starts.length, cues.length);
});

void test('the second high note climbs without decoding another recording', () => {
  const { audio, starts } = stage();
  for (const value of [1, 2])
    audio.event({ ...cue('foley-aria', value), kind: 'crunch' });
  audio.event(cue('foley-reply', 2));
  assert.deepEqual(
    starts.map((e) => e.rate),
    [1, 1.2, 1],
  );
  assert.equal(starts[0]?.buffer, starts[1]?.buffer);
});

void test('course preparation warms every local cue even while audio is suspended', async () => {
  const { audio, context, starts } = stage();
  const cache = new Map<string, unknown>();
  // Stand in for files already decoded on a previous visit to this course.
  for (const id of levelAudio('farm', false)) cache.set(id, {});
  Object.assign(audio, { buffers: cache });
  context.state = 'suspended';
  await audio.prepareLevel('farm', false);
  assert.equal(starts.length, 0);
  const prepared = cues.map((sound) => cache.get(sound));
  context.state = 'running';
  for (const sound of cues) {
    audio.event(cue(sound));
    audio.reset();
  }
  assert.equal(starts.length, cues.length);
  for (const [index, { buffer }] of starts.entries()) {
    assert.equal(buffer, prepared[index], cues[index]);
    assert.equal(buffer.numberOfChannels, 1);
    assert.equal(buffer.sampleRate, ARCADE_SAMPLE_RATE);
  }
});

void test('each offline cue has a distinct repeatable waveform with clean edges and mix headroom', () => {
  assert.deepEqual(new Set(ARCADE_AUDIO), new Set(cues));
  const signatures = new Set<string>();
  let bytes = 0;
  for (const id of ARCADE_AUDIO) {
    const pcm = renderArcade(id);
    bytes += pcm.byteLength;
    const duration = pcm.length / ARCADE_SAMPLE_RATE;
    assert.ok(duration > 0.05 && duration < 1, id);
    assert.equal(pcm[0], 0, id);
    assert.equal(pcm[pcm.length - 1], 0, id);
    let peak = 0,
      energy = 0,
      dc = 0,
      onset = 0;
    for (const [i, value] of pcm.entries()) {
      if (i < ARCADE_SAMPLE_RATE * 0.012)
        onset = Math.max(onset, Math.abs(value));
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
      dc += value;
    }
    const rms = Math.sqrt(energy / pcm.length);
    assert.ok(onset > 0.02, id + ' has a late attack');
    assert.ok(peak > 0.12 && peak < 0.67, id + ' peak ' + peak);
    assert.ok(rms > 0.04 && rms < 0.18, id + ' RMS ' + rms);
    assert.ok(Math.abs(dc / pcm.length) < 0.002, id + ' DC offset');
    assert.deepEqual(renderArcade(id), pcm);
    signatures.add(createHash('sha256').update(pcm).digest('hex'));
  }
  assert.equal(signatures.size, cues.length);
  assert.ok(bytes < 768 * 1024, 'whole mono bank fits below 768 KiB');
});

void test('each friend pickup retains a pitched C5 chime under its own call', () => {
  for (const id of ARCADE_AUDIO) {
    if (!id.startsWith('join-')) continue;
    const pcm = renderArcade(id);
    // Project the attack onto the expected fundamental and both adjacent
    // semitones so a silent or badly detuned melodic layer cannot pass.
    const component = (hz: number) => {
      const n = Math.floor(ARCADE_SAMPLE_RATE * 0.125);
      let x = 0,
        y = 0;
      for (const [i, value] of pcm.subarray(0, n).entries()) {
        const phase = (Math.PI * 2 * hz * i) / ARCADE_SAMPLE_RATE;
        x += value * Math.cos(phase);
        y += value * Math.sin(phase);
      }
      return Math.hypot(x, y) / n;
    };
    const center = component(523.25);
    assert.ok(center > 0.045, id);
    assert.ok(center > 3 * Math.max(component(493.88), component(554.37)), id);
  }
});

void test('late impact events after disposal cannot reach stale ducking or effect nodes', () => {
  const { audio, context, starts } = stage();
  Object.assign(context, { currentTime: 0, close: () => Promise.resolve() });
  let scheduled = 0;
  const gain = {
    value: 1,
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    setTargetAtTime() {
      scheduled++;
    },
  };
  Object.assign(audio, { duckGain: { gain } });
  audio.dispose();
  const drained = scheduled;
  audio.event({ ...cue('stampede'), kind: 'crunch' });
  assert.equal(scheduled, drained);
  assert.equal(starts.length, 0);
});

void test('missing sample tones share ten effect slots and yield to a crew call', () => {
  const { audio, starts, context } = stage();
  let tones = 0;
  let detached = 0;
  const ringing: { onended?: () => void }[] = [];
  Object.assign(context, {
    currentTime: 1,
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          setTargetAtTime() {},
          cancelScheduledValues() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    },
    createOscillator() {
      const tone = {
        onended: undefined,
        frequency: { value: 0 },
        connect() {},
        start() {
          tones++;
        },
        stop() {},
        disconnect() {
          detached++;
        },
      };
      ringing.push(tone);
      return tone;
    },
  });
  for (let i = 0; i < 25; i++) audio.note(150, 0.06);
  assert.equal(tones, 10);
  context.currentTime += 0.02;
  audio.event(cue('go-eggatha'));
  assert.equal(starts.length, 1);
  assert.equal(detached, 0);
  ringing[0]?.onended?.();
  assert.equal(detached, 1);
  audio.reset();
  for (const tone of ringing) tone.onended?.();
  assert.equal(detached, tones);
});

void test('a rupture can reclaim a spent punch tail but cannot cut a fresh hit or replace a sustained sound', async () => {
  const { audio, context, starts } = stage();
  const short = context.createBuffer(1, 22050, 22050);
  const long = context.createBuffer(1, 22050, 22050);
  for (const buffer of [short, long]) Object.assign(buffer, { duration: 1 });
  short.getChannelData().fill(0.36, 0, 3308);
  long.getChannelData().fill(0.36);
  Object.assign(context, {
    currentTime: 0,
    decodeAudioData(data: ArrayBuffer) {
      return Promise.resolve(data.byteLength === 1 ? short : long);
    },
  });
  if (!audio.context) assert.fail('Missing audio context');
  const quick = await decodeSample(
    audio.context,
    new ArrayBuffer(1),
    'donkey-punch',
  );
  const ringing = await decodeSample(
    audio.context,
    new ArrayBuffer(2),
    'boing',
  );
  Object.assign(audio, {
    buffers: new Map([
      ['donkey-punch', quick],
      ['boing', ringing],
      ['gut-bomb', ringing],
    ]),
  });
  for (let i = 0; i < 9; i++) audio.event(cue('boing'));
  audio.event(cue('donkey-punch'));
  Object.assign(context, { currentTime: 0.12 });
  audio.event(cue('gut-bomb'));
  assert.equal(starts.length, 10);
  Object.assign(context, { currentTime: 0.28 });
  audio.event(cue('gut-bomb'));
  assert.equal(starts.length, 11);
  audio.event(cue('gut-bomb'));
  assert.equal(starts.length, 11);
  audio.reset();
  audio.event(cue('donkey-punch'));
  assert.equal(starts.length, 12);
});
