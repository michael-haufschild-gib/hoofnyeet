import { test, expect } from './fixtures';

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
