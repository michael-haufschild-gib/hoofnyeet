import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import drums from '../assets/audio/percussion/recordings.json';
import players from '../assets/audio/soloists/recordings.json';
import kit from '../lib/game/audio/orchestra/percussion.json';
import voices from '../lib/game/audio/orchestra/soloists.json';
import { roadCharts } from '../lib/game/audio/orchestra/road-charts';
import { leadNote } from '../lib/game/audio/orchestra/solo';
import { strike } from '../lib/game/audio/orchestra/percussion';
import { unpackTake, soundAt } from '../lib/game/audio/orchestra/sampler';
import { MUSIC_HZ } from '../lib/game/audio/instruments';
import { allocateScore, writeScore } from '../lib/game/audio/score';
import { playMeasures } from '../lib/game/audio/house/notation';
import { WORLDS, type WorldId } from '../lib/game/content';

const worlds = [
  'morgue',
  'flume',
  'aviary',
  'crypt',
  'noon',
  'nebula',
] as const;

void test('each score has its own traceable soloist and percussion, with both banks under 145 KiB of decoded mono samples', () => {
  const unique = new Set<string>();
  for (const section of [drums, players]) {
    assert.deepEqual(
      new Set(section.map(({ world }) => world)),
      new Set(worlds),
    );
    for (const take of section) {
      assert.equal(take.generator, 'ElevenLabs Sound Effects');
      const bytes = readFileSync(take.originalPath);
      const hash = createHash('sha256').update(bytes).digest('hex');
      assert.equal(hash, take.sha256);
      unique.add(hash);
    }
  }
  assert.equal(unique.size, 12);
  let bytes = 0;
  for (const world of worlds) {
    const {
      lead,
      drums: [snare, ticks],
    } = roadCharts[world];
    assert.equal(players.find((sample) => sample.world === world)?.id, lead);
    assert.match(snare, /^[.x]{8}$/);
    assert.match(ticks, /^[.x]{8}$/);
    const voice = voices[lead];
    const sound = unpackTake(voice.audio);
    assert.equal(unpackTake(voice.audio), sound);
    assert.ok(voice.loop > 400 && voice.loop < sound.length, lead);
    // The fractional next sample wraps to the beginning of the sustain.
    const seam = soundAt(sound, sound.length - 0.001, voice.loop);
    const first = soundAt(sound, sound.length - voice.loop);
    assert.ok(Math.abs(seam - first) < 0.002, voice.hz.toString());
    bytes += unpackTake(kit[world]).byteLength + sound.byteLength;
  }
  assert.ok(bytes < 145 * 1024, String(bytes));
});

function signature(world: WorldId, play = writeScore) {
  const tracks = allocateScore((n) => new Float32Array(n));
  const music = play(world, tracks);
  while (!music.next().done) continue;
  const hash = createHash('sha256');
  for (const part of Object.values(tracks)) hash.update(part);
  return hash.digest('hex');
}

void test('the first three circuits sound identical with or without the optional studio bank', () => {
  for (const { id } of WORLDS.slice(0, 18)) {
    assert.equal(signature(id, playMeasures), signature(id), id);
  }
  for (const world of worlds)
    assert.throws(() => signature(world, playMeasures), /Missing sheet music/);
});

void test('all six scores repeat exactly and long notes and offbeat hits release silently even across a cut', () => {
  for (const world of worlds) {
    const voice = roadCharts[world].lead;
    const chord = new Float32Array(MUSIC_HZ);
    leadNote(chord, voice, 0, 1, 67, 0.81, -2);
    assert.equal(chord[0], 0, voice);
    assert.equal(chord.at(-1), 0, voice);
    assert.ok(
      chord.slice(-1200).some((x) => Math.abs(x) > 0.01),
      voice,
    );
    const hit = new Float32Array(875);
    strike(hit, world, 0.017, 1, 0.73);
    assert.equal(hit[0], 0);
    assert.equal(hit.at(-1), 0);
    assert.ok(
      hit.some((x) => Math.abs(x) > 0.03),
      world,
    );
    assert.equal(signature(world), signature(world), world);
  }
});
