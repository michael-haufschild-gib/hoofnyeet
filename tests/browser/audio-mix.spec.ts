import { test, expect } from './fixtures';
import type { HorseAudio } from '../../lib/game/audio';
type AudioProbe = {
  voices: Map<AudioBufferSourceNode, { priority: number; gain: GainNode }>;
  buffers: Map<string, AudioBuffer>;
  loading: ReadonlyMap<string, unknown>;
  load(id: string): Promise<AudioBuffer | null>;
};

test('the bounded mix preserves nuclear and player cues, then clears incident tails on reset', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const proof = await page.evaluate(async () => {
    const path = '/lib/game/audio.ts';
    const { HorseAudio: Audio } = await import(path);
    const audio = new Audio() as HorseAudio;
    await audio.unlock();
    await audio.prepareLevel('farm', false);
    const probe = audio as unknown as AudioProbe;
    for (let i = 0; i < 10; i++)
      audio.event({ kind: 'crunch', sound: 'blood-bag', x: 0, y: 0 });
    const full = probe.voices.size;
    audio.event({
      kind: 'crunch',
      sound: 'nuclear',
      id: 'one-nuke',
      x: 0,
      y: 0,
    });
    audio.event({ kind: 'flap', x: 0, y: 0 });
    const priorities = [...probe.voices.values()].map((v) => v.priority);
    audio.event({
      kind: 'crunch',
      sound: 'nuclear',
      id: 'one-nuke',
      x: 0,
      y: 0,
    });
    const unique = [...probe.voices.values()].filter(
      (v) => v.priority === 3,
    ).length;
    const old = [...probe.voices.keys()];
    audio.reset();
    const cleared = probe.voices.size === 0;
    audio.event({
      kind: 'crunch',
      sound: 'nuclear',
      id: 'one-nuke',
      x: 0,
      y: 0,
    });
    const fresh = [...probe.voices.keys()].every((v) => !old.includes(v));
    audio.dispose();
    return { full, priorities, unique, cleared, fresh };
  });
  expect(proof.full).toBe(10);
  expect(proof.priorities.length).toBe(10);
  expect(proof.priorities).toContain(3);
  expect(proof.priorities).toContain(2);
  expect(proof.unique).toBe(1);
  expect(proof.cleared && proof.fresh).toBe(true);
});

test('a stalled native decoder times out and a retry really decodes the sound', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const proof = await page.evaluate(async () => {
    const path = '/lib/game/audio.ts';
    const { HorseAudio: Audio } = await import(path);
    const audio = new Audio() as HorseAudio;
    await audio.unlock();
    const probe = audio as unknown as AudioProbe,
      context = audio.context!;
    const decode = context.decodeAudioData.bind(context);
    context.decodeAudioData = () => new Promise<AudioBuffer>(() => {});
    const timeout = window.setTimeout;
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
      timeout(fn, ms === 20000 ? 80 : ms, ...args)) as typeof window.setTimeout;
    let first: AudioBuffer | null;
    try {
      first = await probe.load('kick');
    } finally {
      window.setTimeout = timeout;
      context.decodeAudioData = decode;
    }
    const retained = probe.loading.has('kick') || probe.buffers.has('kick');
    const retry = await probe.load('kick');
    audio.dispose();
    return {
      timedOut: first === null,
      retained,
      decoded: !!retry && retry.length > 0,
    };
  });
  expect(proof).toEqual({ timedOut: true, retained: false, decoded: true });
});

test('a loaded impact hits immediately, cuts through a pile and follows the cartoon substitute setting', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const result = await page.evaluate(async () => {
    const c = window.__hoof;
    const audio = c.audio;
    const probe = audio as unknown as AudioProbe;
    await audio.unlock();
    await audio.prepareLevel('farm', false, undefined, undefined, undefined, {
      mode: 'quick',
      equipment: [],
    });
    await audio.prepareComedy(10);
    const sound = (id: string, value = 0.9) =>
      audio.event({ kind: 'crunch', sound: id, value, x: 1, y: 2 });
    const active = (id: string) =>
      [...probe.voices.keys()].some((v) => v.buffer === probe.buffers.get(id));
    const wet = ['hide-scrape', 'meat-slap', 'gut-bomb'];
    const dry = ['stamp', 'splat', 'water'];
    audio.reset();
    const volume = (id: string) =>
      [...probe.voices].find(([v]) => v.buffer === probe.buffers.get(id))?.[1]
        .gain.gain.value ?? 0;
    sound('woodbreak');
    const isolated = volume('woodbreak');
    sound('gut-bomb');
    const quietHit = volume('gut-bomb');
    audio.reset();
    sound('meat-slap');
    for (const id of [
      'woodbreak',
      'boing',
      'kick',
      'teethchomp',
      'piano',
      'gas-spring',
      'foley-oh',
    ]) {
      sound(id);
      sound(id);
    }
    const debris = probe.voices.size;
    if (!active('gas-spring')) throw Error('Missing crossover spring');
    const soft = volume('woodbreak');
    sound('gut-bomb');
    const busyHit = volume('gut-bomb');
    audio.reset();
    sound('meat-slap');
    for (let i = 0; i < 9; i++) sound('blood-bag');
    sound('pig-turbo', 2500);
    const boost = active('pig-turbo');
    audio.reset();
    sound('hide-scrape');
    for (let i = 0; i < 9; i++) sound('hell-burp');
    sound('explosion');
    const heard = active('hide-scrape') && !active('explosion');
    audio.reset();
    // A WebKit buffer can include 26 ms of silent encoder padding. Listen
    // to the first 25 ms the sampler actually plays, including its offset.
    const graphPath = '/lib/game/audio/graph.ts';
    const { playBuffer, Voices } = await import(graphPath);
    const onsets = [];
    for (const id of wet) {
      const buffer = probe.buffers.get(id);
      if (!buffer) throw Error('Missing ' + id);
      const mix = new OfflineAudioContext(1, 1200, 48000);
      const bus = mix.createGain();
      bus.connect(mix.destination);
      playBuffer(mix, bus, new Voices(), buffer, id, 1, 1);
      const attack = (await mix.startRendering()).getChannelData(0);
      onsets.push(attack.some((n) => Math.abs(n) > 0.01));
    }
    sound('hide-scrape', 0.34);
    sound('meat-slap', 0.65);
    sound('gut-bomb');
    const first = [...probe.voices.keys()].map((v) => v.playbackRate.value);
    const allWet = wet.every(active);
    audio.reset();
    for (let i = 0; i < 10; i++) sound('meat-slap');
    sound('gut-bomb');
    sound('donkey-punch');
    const clash =
      probe.voices.size === 10 && active('gut-bomb') && active('donkey-punch');
    audio.reset();
    c.save.gentle = true;
    c.syncPreferences();
    for (const id of wet) sound(id);
    const allDry = dry.every(active) && !wet.some(active);
    audio.reset();
    return {
      onsets,
      first,
      allWet,
      allDry,
      clash,
      quietHit,
      busyHit,
      isolated,
      soft,
      boost,
      heard,
      debris,
    };
  });
  expect(result.debris).toBe(8);
  expect(result.heard).toBe(true);
  expect(result.soft).toBeGreaterThan(0);
  expect(result.soft).toBeLessThan(result.isolated);
  expect(result.busyHit).toBeGreaterThan(result.quietHit * 1.25);
  expect(result.boost).toBe(true);
  expect(result.onsets).toEqual([true, true, true]);
  expect(result.allWet && result.allDry && result.clash).toBe(true);
  expect(result.first).toHaveLength(3);
  expect(result.first[0]).toBeGreaterThan(result.first[1] ?? Infinity);
  expect(result.first[1]).toBeGreaterThan(result.first[2] ?? Infinity);
});

test('an interrupted hit and fallback tone reach silence on the native sample clock', async ({
  page,
}) => {
  await page.goto('/audio/manifest.json');
  const result = await page.evaluate(async () => {
    const graphPath = '/lib/game/audio/graph.ts';
    const graph: typeof import('../../lib/game/audio/graph') = await import(
      graphPath
    );
    const rate = 48000;
    const stop = 2048;
    const audio = new OfflineAudioContext(2, 4096, rate);
    const context = audio as unknown as AudioContext;
    const mix = audio.createChannelMerger(2);
    mix.connect(audio.destination);
    const hit = audio.createGain();
    const note = audio.createGain();
    hit.connect(mix, 0, 0);
    note.connect(mix, 0, 1);
    // A flat, loud input makes a hard cut unmistakable on any device.
    const buffer = audio.createBuffer(1, rate, rate);
    buffer.getChannelData(0).fill(0.8);
    const slots = new graph.Voices();
    graph.playBuffer(context, hit, slots, buffer, 'blood-bag', 1, 1);
    graph.stopVoices(slots, stop / rate);
    graph.playTone(context, note, slots, 175, 0.065, 0.1);
    const rendered = await audio.startRendering();
    const strike = rendered.getChannelData(0);
    const tone = rendered.getChannelData(1);
    function difference(pcm: Float32Array, start: number) {
      let peak = 0;
      for (let i = start; i < pcm.length; i++)
        peak = Math.max(peak, Math.abs((pcm[i] ?? 0) - (pcm[i - 1] ?? 0)));
      return peak;
    }
    return {
      before: strike[stop - 1],
      middle: strike[stop + 192],
      step: difference(strike, stop),
      silent: strike.subarray(stop + 480).every((s) => s === 0),
      tone: tone.some((s) => Math.abs(s) > 0.04),
      end: difference(tone, Math.round(rate * 0.064)),
      quiet: tone.subarray(Math.ceil(rate * 0.065)).every((s) => s === 0),
    };
  });
  expect(result.before).toBeCloseTo(0.52, 3);
  expect(result.middle).toBeGreaterThan(0.05);
  expect(result.middle).toBeLessThan(0.46);
  expect(result.step).toBeLessThan(0.003);
  expect(result.silent && result.tone && result.quiet).toBe(true);
  expect(result.end).toBeLessThan(0.00005);
});

test('reversing a fade inside a render block turns smoothly before the next release', async ({
  page,
}) => {
  await page.goto('/audio/manifest.json');
  const result = await page.evaluate(async () => {
    const path = '/lib/game/audio/envelope.ts';
    const { fadeTo }: typeof import('../../lib/game/audio/envelope') =
      await import(path);
    const rate = 48000;
    const audio = new OfflineAudioContext(1, 2048, rate);
    const level = audio.createGain();
    const tone = audio.createConstantSource();
    tone.offset.value = 0.5;
    tone.connect(level);
    level.connect(audio.destination);
    tone.start();
    fadeTo(level.gain, 256 / rate, 0);
    fadeTo(level.gain, 511 / rate, 1);
    fadeTo(level.gain, 786 / rate, 0);
    const samples = (await audio.startRendering()).getChannelData(0);
    let jump = 0;
    for (let i = 1; i < samples.length; ++i)
      jump = Math.max(jump, Math.abs(samples[i]! - samples[i - 1]!));
    return {
      jump,
      dip: samples[510],
      high: samples[785],
      quiet: samples.subarray(1200).every((v) => v === 0),
    };
  });
  expect(result.dip).toBeLessThan(0.2);
  expect(result.high).toBeGreaterThan(0.36);
  expect(result.jump).toBeLessThan(0.003);
  expect(result.quiet).toBe(true);
});

test('stealing a quiet fallback tone never restores its attack volume', async ({
  page,
}) => {
  await page.goto('/audio/manifest.json');
  const edge = await page.evaluate(async () => {
    const path = '/lib/game/audio/graph.ts';
    const graph: typeof import('../../lib/game/audio/graph') = await import(
      path
    );
    const context = new OfflineAudioContext(1, 4096, 48000);
    const output = context.createGain();
    output.connect(context.destination);
    const slots = new graph.Voices();
    graph.playTone(
      context as unknown as AudioContext,
      output,
      slots,
      135,
      0.09,
      0.4,
    );
    graph.stopVoices(slots, 2048 / 48000);
    const samples = (await context.startRendering()).getChannelData(0);
    let swing = 0;
    for (let i = 2048; i < 2560; i++)
      swing = Math.max(swing, Math.abs(samples[i]! - samples[i - 1]!));
    return {
      swing,
      before: Math.abs(samples[2047]!),
      after: Math.abs(samples[2048]!),
      silent: samples.subarray(2530).every((x) => x === 0),
    };
  });
  expect(edge.before).toBeGreaterThan(0.005);
  expect(edge.after).toBeLessThan(0.05);
  expect(edge.swing).toBeLessThan(0.002);
  expect(edge.silent).toBe(true);
});
