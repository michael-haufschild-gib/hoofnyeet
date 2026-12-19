import { test, expect } from './fixtures';
import type { HorseAudio } from '../../lib/game/audio';
type AudioProbe = {
  voices: Map<AudioBufferSourceNode, { priority: number; gain: GainNode }>;
  buffers: Map<string, AudioBuffer>;
  loading: Map<string, Promise<AudioBuffer | null>>;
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
    await audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      undefined,
      [],
    );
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
    const onsets = wet.map((id) => {
      const buffer = probe.buffers.get(id);
      if (!buffer) throw Error('Missing ' + id);
      const attack = buffer
        .getChannelData(0)
        .subarray(0, Math.floor(0.025 * buffer.sampleRate));
      return attack.some((n) => Math.abs(n) > 0.01);
    });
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
