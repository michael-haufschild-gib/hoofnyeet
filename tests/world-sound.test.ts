import { MUSIC_AUDIO, courseTrack } from '../lib/game/audio/mix/backing';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  ARCADE_AUDIO,
  ARCADE_SAMPLE_RATE,
  isArcadeAudio,
  renderArcade,
} from '../lib/game/audio/arcade';
import { CHARTS } from '../lib/game/audio/charts';
import { scoreCue } from '../lib/game/audio/conductor';
import { eventAudio, levelAudio } from '../lib/game/catalogue/audio-assets';
import { KITS, type KitWorld } from '../lib/game/catalogue/kits';
import { WORLDS, worldById } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { studio } from './support/studio';

const tours = Object.keys(KITS) as KitWorld[];

void test('local hosts sing and deploy with unique, pitched calls, each bank under 768 KiB', () => {
  const common = ARCADE_AUDIO.reduce(
    (n, id) => n + renderArcade(id).byteLength,
    0,
  );
  const waves = new Set<string>();
  const chirps = new Map<string, Float32Array>();
  assert.equal(ARCADE_AUDIO.length, 20);
  for (const world of tours) {
    let bytes = common;
    for (const prefix of ['join-', 'go-']) {
      const sound = prefix + KITS[world].guest;
      if (!isArcadeAudio(sound)) assert.fail(sound);
      assert.ok(!ARCADE_AUDIO.includes(sound));
      assert.deepEqual(eventAudio({ sound, x: 0, y: 0, kind: 'crew' }), []);
      const pcm = renderArcade(sound);
      bytes += pcm.byteLength;
      assert.deepEqual(pcm, renderArcade(sound));
      assert.equal(pcm[0], 0);
      assert.equal(pcm.at(-1), 0);
      assert.ok(pcm.length < ARCADE_SAMPLE_RATE);
      let energy = 0,
        peak = 0;
      for (const x of pcm) {
        peak = Math.max(peak, Math.abs(x));
        energy += x * x;
      }
      const rms = Math.sqrt(energy / pcm.length);
      assert.ok(peak > 0.12 && peak < 0.67);
      assert.ok(rms > 0.04 && rms < 0.18);
      if (prefix === 'join-') {
        // All introductions share two chimes. Compare only the sung syllable.
        const syllable = pcm.subarray(
          Math.round(0.034 * ARCADE_SAMPLE_RATE),
          Math.round(0.123 * ARCADE_SAMPLE_RATE),
        );
        for (const [prior, other] of chirps) {
          const energy = syllable.reduce(
            (sum, x, i) => sum + (x - (other[i] ?? 0)) ** 2,
            0,
          );
          assert.ok(
            Math.sqrt(energy / syllable.length) > 0.04,
            prior + ' / ' + sound,
          );
        }
        chirps.set(sound, syllable);
      }
      waves.add(createHash('sha256').update(pcm).digest('hex'));
    }
    assert.ok(bytes < 768 * 1024);
  }
  assert.equal(waves.size, tours.length * 2);
});

void test('the host bank follows a full course change, releases old voices and skips long downloads', async () => {
  const { audio, tracks, context } = await studio();
  const cache = new Map<string, AudioBuffer>();
  Object.assign(audio, { buffers: cache });
  try {
    for (const world of [...tours, 'farm'] as const) {
      audio.reset();
      const progress: number[] = [];
      tracks.length = 0;
      await audio.prepareLevel(world, false, (n) => progress.push(n));
      assert.equal(progress.at(-1), 1);
      assert.deepEqual(
        progress,
        [...progress].sort((a, b) => a - b),
      );
      const expected = levelAudio(world, false).filter(
        (key) =>
          world === 'farm' || !MUSIC_AUDIO.some((track) => track === key),
      );
      assert.deepEqual(tracks, expected);
      for (const [id, kit] of Object.entries(KITS)) {
        for (const sound of ['join-' + kit.guest, 'go-' + kit.guest])
          assert.equal(cache.has(sound), id === world, sound);
      }
      const built = context.frames.length;
      if (world !== 'farm')
        for (const prefix of ['join-', 'go-']) {
          const sound: string = prefix + KITS[world].guest;
          audio.event({ kind: 'crew', x: 0, y: 0, sound });
          assert.equal(context.starts.at(-1)?.buffer, cache.get(sound));
        }
      assert.equal(context.frames.length, built);
    }
  } finally {
    audio.dispose();
  }
});

void test('new orchestras carry their own music through approach, flight, wreck and results with no extra synthesis', async () => {
  const { audio, tracks, context } = await studio();
  try {
    audio.effects = false; // Music only. The run-up also has a recorded hoof loop.
    const leads = new Set(WORLDS.map(({ id }) => CHARTS[id].lead));
    assert.equal(leads.size, WORLDS.length);
    const s = createGame();
    for (const world of tours) {
      audio.reset();
      s.world = world;
      s.phase = 'countdown';
      s.boss = true;
      s.time = 0;
      tracks.length = 0;
      s.sceneTime = 2.5;
      await audio.prepare([], s);
      const built = context.frames.length;
      assert.equal(scoreCue(s, 1)?.offset, 2.5);
      for (const phase of [
        'countdown',
        'runup',
        'approach',
        'compression',
        'flight',
        'landing',
        'results',
      ] as const) {
        s.phase = phase;
        audio.tick(s);
        assert.ok(scoreCue(s, 1), world + '/' + phase);
        assert.ok(context.live().length >= 3 && context.live().length <= 6);
        context.currentTime += 0.2;
        s.sceneTime += 0.2;
      }
      assert.equal(context.frames.length, built);
      assert.deepEqual(tracks, []);
    }
  } finally {
    audio.dispose();
  }
});

void test('on a declined score allocation exactly one real standby track is prepared, matching the correct boss act', async () => {
  const { audio, tracks, context } = await studio();
  try {
    context.declined = true;
    const s = createGame();
    s.phase = 'flight';
    for (const world of tours)
      for (const boss of [true, false]) {
        tracks.length = 0;
        s.world = world;
        s.boss = boss;
        await audio.prepare([], s);
        const standby = courseTrack(world, boss);
        assert.ok(MUSIC_AUDIO.some((id) => id === standby));
        if (boss)
          assert.equal(standby, 'boss-act' + (worldById(world).act + 1));
        assert.deepEqual(tracks, [standby]);
        audio.tick(s);
        await Promise.resolve();
        assert.equal(tracks.at(-1), standby);
        assert.equal(
          context
            .live()
            .filter((source) => source.loop && source.stopAt === Infinity)
            .length,
          1,
        );
      }
  } finally {
    audio.dispose();
  }
});
