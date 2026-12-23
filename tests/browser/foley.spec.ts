import { test, expect } from './fixtures';
import type { HorseAudio } from '../../lib/game/audio';

test('short mono cues play at the written pitch in a 48kHz mix without another download', async ({
  page,
}) => {
  const fetched: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/audio/foley-')) fetched.push(r.url());
  });
  await page.goto('/');
  const observations = await page.evaluate(async () => {
    const path = '/lib/game/audio/generated.ts';
    const { generate } = await import(path);
    const out = [];
    for (const key of [
      'foley-shutter',
      'foley-cork',
      'foley-twang',
      'foley-tenor',
      'foley-flub',
    ]) {
      const ctx = new OfflineAudioContext(1, 48000, 48000);
      const buffer: AudioBuffer = generate(ctx, new Map(), key);
      const voice = ctx.createBufferSource();
      voice.buffer = buffer;
      voice.connect(ctx.destination);
      voice.start(0);
      const pcm = (await ctx.startRendering()).getChannelData(0);
      let peak = 0,
        loud = 0,
        last = 0;
      for (const [index, p] of pcm.entries()) {
        peak = Math.max(peak, Math.abs(p));
        if (Math.abs(p) > 0.004) last = index;
        loud += p * p;
      }
      out.push({
        key,
        rate: buffer.sampleRate,
        peak,
        rms: Math.sqrt(loud / (buffer.duration * 48000)),
        tail: buffer.duration - last / 48000,
      });
    }
    return out;
  });
  expect(fetched).toEqual([]);
  for (const { key, rate, peak, rms, tail } of observations) {
    expect(rate, key).toBe(key === 'foley-shutter' ? 22050 : 11025);
    expect(peak, key).toBeLessThan(0.675);
    expect(rms, key).toBeGreaterThan(0.055);
    expect(Math.abs(tail), key).toBeLessThan(0.053);
  }
});

test('phone sound effects decode to rounded attacks with enough headroom for a pileup', async ({
  page,
}) => {
  await page.goto('/');
  const cues = await page.evaluate(async () => {
    const ctx = new OfflineAudioContext(1, 44100, 44100);
    const results = [];
    for (const id of [
      'squish',
      'bone-pop',
      'ring',
      'organ-windup',
      'sausage-march',
      'equip',
      'glassbreak',
      'retina-zap',
    ]) {
      const src = await fetch('/audio/' + id + '.mp3');
      const clip = await ctx.decodeAudioData(await src.arrayBuffer());
      let energy = 0,
        edges = 0,
        peak = 0,
        last = 0;
      for (const v of clip.getChannelData(0)) {
        energy += v * v;
        peak = Math.max(peak, Math.abs(v));
        edges += (v - last) ** 2;
        last = v;
      }
      // RMS of the first difference relative to the signal distinguishes
      // repeated brittle ticks from a warm thud at the same playback level.
      results.push({
        id,
        rms: Math.sqrt(energy / clip.length),
        peak,
        edge: Math.sqrt(edges / energy),
      });
    }
    return results;
  });
  for (const { id, rms, peak, edge } of cues) {
    expect(rms, id).toBeGreaterThan(0.021);
    expect(peak, id).toBeLessThan(0.68);
    expect(edge, id).toBeLessThan(0.3);
  }
});

test('a cold farm keeps compact voices and the boot reveal crests on time in the 48 kHz mix', async ({
  page,
}) => {
  await page.goto('/audio/manifest.json');
  const result = await page.evaluate(async () => {
    const engine = '/lib/game/audio.ts';
    const graph = '/lib/game/audio/graph.ts';
    const catalogue = '/lib/game/catalogue/audio-assets.ts';
    const { HorseAudio: Audio } = await import(engine);
    const { playBuffer, Voices } = await import(graph);
    const { EFFECT_AUDIO } = await import(catalogue);
    const player: HorseAudio = new Audio({ monitor: false });
    const { buffers } = player as unknown as {
      buffers: Map<string, AudioBuffer>;
    };
    try {
      await player.unlock();
      await player.prepareLevel(
        'farm',
        false,
        undefined,
        undefined,
        undefined,
        {
          mode: 'quick',
          equipment: ['spring'],
        },
      );
      const memory = [...buffers].reduce(
        (sum, [id, clip]) =>
          EFFECT_AUDIO.includes(id)
            ? sum + clip.length * clip.numberOfChannels * 4
            : sum,
        0,
      );
      const hoof = buffers.get('gallop');
      if (!hoof) throw Error('No hooves');
      const first = hoof.getChannelData(0).findIndex((p) => Math.abs(p) >= 0.2);
      const mix = [];
      for (const id of [
        'boing',
        'teethchomp',
        'giblet-burp',
        'giblet-pop',
        'giblet-squeak',
      ]) {
        const clip = buffers.get(id);
        if (!clip) throw Error('Missing ' + id);
        const c = new OfflineAudioContext(1, 48000, 48000);
        const bus = c.createGain();
        bus.connect(c.destination);
        playBuffer(c, bus, new Voices(), clip, id, 1, 1);
        const samples = (await c.startRendering()).getChannelData(0);
        const attack = samples.findIndex((p) => Math.abs(p) > 0.01);
        let peak = 0,
          crest = 0;
        for (const [i, v] of samples.entries()) {
          if (Math.abs(v) <= peak) continue;
          peak = Math.abs(v);
          crest = i;
        }
        mix.push({
          id,
          rate: clip.sampleRate,
          attack: attack / 48000,
          peak,
          crest: crest / 48000,
        });
      }
      return { memory, mix, hoofAt: first / hoof.sampleRate };
    } finally {
      player.dispose();
    }
  });
  expect(result.memory).toBeLessThan(8.5 * 1024 * 1024);
  expect(result.hoofAt).toBeGreaterThan(0);
  expect(result.hoofAt).toBeLessThan(0.045);
  for (const { id, rate, attack, peak, crest } of result.mix) {
    expect(rate, id).toBe(22050);
    expect(attack, id).toBeGreaterThanOrEqual(0);
    expect(attack, id).toBeLessThan(0.01);
    expect(peak, id).toBeGreaterThan(0.28);
    expect(peak, id).toBeLessThan(0.44);
    if (id.startsWith('giblet-')) {
      expect(crest, id).toBeGreaterThan(0.115);
      expect(crest, id).toBeLessThan(0.151);
    } else expect(crest, id).toBeLessThan(0.055);
  }
});
