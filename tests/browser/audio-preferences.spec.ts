import { test, expect, openArena } from './fixtures';
import { quickCountdown } from './inputs';
import type { HorseAudio } from '../../lib/game/audio';
import type { GameState } from '../../lib/game/simulation';
import { soundLevels } from './audio-meter';

test('muting each sound bus stays absolute through dense impact ducking and later unmute', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const levels = await soundLevels(page);
  const proof = await levels.evaluate(async (read) => {
    const audioPath = '/lib/game/audio.ts',
      simPath = '/lib/game/simulation.ts';
    const { HorseAudio: Audio } = await import(audioPath);
    const { createGame } = await import(simPath);
    const audio = new Audio() as HorseAudio;
    try {
      await audio.unlock();
      await audio.prepareLevel('farm', false);
      const state = createGame() as GameState;
      audio.tick(state);
      audio.music = false;
      audio.effects = false;
      const samples: number[][] = [];
      for (let i = 0; i < 4; i++) {
        audio.event({ kind: 'crunch', sound: 'nuclear', x: 0, y: 0 });
        samples.push(await read(audio));
      }
      audio.music = true;
      audio.effects = true;
      const unmuted = await read(audio);
      return { samples, unmuted };
    } finally {
      audio.dispose();
    }
  });
  expect(proof.samples).toEqual([
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ]);
  expect(proof.unmuted[0]).toBeCloseTo(0.28);
  expect(proof.unmuted[1]).toBe(1);
});

test('a title silenced by the browser offers sound, and Mute puts the audio device back to sleep', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const mute = page.getByRole('button', { name: 'Mute sound', exact: true });
  const enable = page.getByRole('button', {
    name: 'Enable sound',
    exact: true,
  });
  // Playwright's WebKit takes opening a page for a gesture and plays at once.
  if (browserName !== 'webkit') {
    await expect(mute).toHaveCount(0);
    await enable.click();
  }
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'running',
  );
  await mute.click();
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'suspended',
  );
  await enable.click();
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'running',
  );
  await expect(mute).toBeVisible();
});

test('silent Resume restarts only the game clock until a bus is enabled', async ({
  page,
}) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'suspended',
  );
  const frozen = await page.evaluate(() => {
    const c = window.__hoof;
    const clocks = { game: c.state.time, audio: c.audio.context!.currentTime };
    c.setPreference('music', false);
    c.setPreference('effects', false);
    return clocks;
  });
  await page.waitForTimeout(250);
  expect(
    await page.evaluate(() => ({
      game: window.__hoof.state.time,
      audio: window.__hoof.audio.context!.currentTime,
      state: window.__hoof.audio.context!.state,
    })),
  ).toEqual({ ...frozen, state: 'suspended' });
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(
    (time) => window.__hoof.state.time > time,
    frozen.game,
  );
  expect(
    await page.evaluate(() => ({
      audio: window.__hoof.audio.context!.currentTime,
      state: window.__hoof.audio.context!.state,
      paused: window.__hoof.state.paused,
    })),
  ).toEqual({ audio: frozen.audio, state: 'suspended', paused: false });
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await page.evaluate(() => window.__hoof.setPreference('music', true));
  expect(await page.evaluate(() => window.__hoof.audio.context?.state)).toBe(
    'suspended',
  );
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'running',
  );
  const levels = await soundLevels(page);
  const gains = await levels.evaluate((read) => read(window.__hoof.audio));
  expect(gains[0]).toBeCloseTo(0.28);
  expect(gains[1]).toBe(0);
  expect(errors).toEqual([]);
});

test('late decoder blocks and hard seeks enter and leave silence without clipping an intact note', async ({
  page,
}) => {
  await page.goto('/');
  const measure = await page.evaluate(async () => {
    const path = '/lib/game/audio/media.ts';
    const { mediaBuffer } = await import(path);
    const rate = 48000;
    const ctx = new OfflineAudioContext(2, 24000, rate);
    const source = ctx.createBufferSource();
    const pcm = ctx.createBuffer(2, 24000, rate);
    for (const ch of [0, 1]) {
      const d = pcm.getChannelData(ch);
      const volume = ch === 0 ? 0.61 : -0.37;
      // A quieter restart eight render blocks into the stream still
      // needs a fade when the cut is only a few samples of the wave.
      for (let i = 1024; i < 2048; i++)
        d[i] = 0.375 * Math.sin(0.105 + (i - 1024) * 0.029);
      d.fill(volume, 4096, 8192);
      d.fill(-volume, 8192, 12288);
      for (let i = 14336; i < 20480; i++)
        d[i] = volume * Math.sin(((i - 14336) * Math.PI) / 64);
    }
    source.buffer = pcm;
    const buffered: AudioNode = await mediaBuffer(ctx);
    source.connect(buffered).connect(ctx.destination);
    source.start(0);
    const mix = await ctx.startRendering();
    return [0, 1].map((ch) => {
      const pcm = mix.getChannelData(ch);
      const source = ch === 0 ? 0.61 : -0.37;
      const delay = 1024;
      let peak = 0;
      for (let i = 4000; i < 14000; i++)
        peak = Math.max(peak, Math.abs(pcm[i]! - pcm[i - 1]!));
      return {
        peak,
        restart: pcm[delay + 1024],
        gain: pcm[delay + 5500]! / source,
        pitch: pcm[delay + 14336 + 1056]! / source,
      };
    });
  });
  for (const channel of measure) {
    expect(channel.peak).toBeLessThan(0.006);
    expect(channel.restart).toBe(0);
    expect(channel.gain).toBeCloseTo(1, 5);
    expect(channel.pitch).toBeCloseTo(1, 5);
  }
});

test('the master keeps a mono note intact through a stereo handoff and plays its whole release', async ({
  page,
}) => {
  await page.goto('/audio/manifest.json');
  const result = await page.evaluate(async () => {
    const path = '/lib/game/audio/graph.ts';
    const graph: typeof import('../../lib/game/audio/graph') = await import(
      path
    );
    async function render(rate: number, continuous: boolean) {
      const audio = new OfflineAudioContext(2, Math.ceil(rate * 0.14), rate);
      const context = audio as unknown as AudioContext;
      const mix = graph.connectGraph(context, false, {
        music: true,
        effects: true,
      });
      mix.output.connect(audio.destination);
      const tone = audio.createBuffer(1, rate, rate);
      tone.getChannelData(0).fill(0.5);
      const voices = new graph.Voices();
      graph.playBuffer(context, mix.effectGain, voices, tone, 'kick', 1, 1);
      graph.stopVoices(voices, 0.08);

      // Both takes contain the same note. A silent stereo track either
      // runs through the release or enters and leaves over the mono note.
      const backing = audio.createConstantSource();
      backing.offset.value = 0;
      const stereo = audio.createGain();
      stereo.channelCountMode = 'explicit';
      backing.connect(stereo);
      stereo.connect(mix.musicGain);
      backing.start(continuous ? 0 : 0.025);
      if (!continuous) backing.stop(0.05);
      return (await audio.startRendering()).getChannelData(0);
    }

    const results = [];
    for (const rate of [8000, 11025, 22050, 44100, 48000, 96000, 192000]) {
      const reference = await render(rate, true);
      const note = await render(rate, false);
      let handoff = 0;
      let release = 0;
      for (let i = 0; i < note.length; ++i) {
        const delta = Math.abs(note[i]! - reference[i]!);
        if (i < rate * 0.08) handoff = Math.max(handoff, delta);
        else release = Math.max(release, delta);
      }
      results.push({
        rate,
        handoff,
        release,
        held: note[Math.round(rate * 0.07)]!,
        quiet: note.subarray(Math.ceil(rate * 0.13)).every((s) => s === 0),
      });
    }
    return results;
  });
  for (const check of result) {
    expect(check.held, String(check.rate)).toBeGreaterThan(0.1);
    expect(check.handoff, String(check.rate)).toBeLessThan(0.00001);
    expect(check.release, String(check.rate)).toBeLessThan(0.00001);
    expect(check.quiet, String(check.rate)).toBe(true);
  }
});
