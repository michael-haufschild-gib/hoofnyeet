import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { HorseAudio } from '../lib/game/audio';
import {
  arcadeRate,
  renderArcade,
  ARCADE_SAMPLE_RATE,
} from '../lib/game/audio/arcade';
import { scoreCue } from '../lib/game/audio/conductor';
import { allocateScore, writeScore } from '../lib/game/audio/score';
import { MUSIC_HZ, hit } from '../lib/game/audio/instruments';
import { CHARTS, stepTime } from '../lib/game/audio/charts';
import { WORLDS } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { GATE, boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { RHYTHM, crashLineup } from '../lib/game/catalogue/crash-show';
import { carol } from '../lib/game/festive/tunes';

void test('title taps, seeks and frame delivery cannot unlock audio without input', () => {
  const audio = new HorseAudio();
  audio.titleBoop('moonique');
  audio.seekMusic(0.7);
  audio.tick(createGame());
  assert.equal(audio.context, null);
});

void test('drums fade their own tails before the room echo, including hits cut by the bar', () => {
  for (const [drum, frames] of [
    ['kick', 3040],
    ['tick', 1072],
    ['snare', 2208],
    ['block', 1184],
  ] as const) {
    const strike = (count: number) => {
      const pcm = new Float32Array(count);
      hit(pcm, drum, 0, 1);
      return pcm;
    };
    const full = strike(frames + 8);
    const clipped = strike(730);
    for (const [sample, end] of [
      [full, frames],
      [clipped, clipped.length],
    ] as const) {
      assert.equal(sample[0], 0);
      assert.equal(sample[end - 1], 0, drum + ' final sample');
      assert.ok(
        sample.subarray(end - 2, end).every((x) => Math.abs(x) < 0.0002),
      );
      assert.ok(sample.subarray(0, 160).some((x) => Math.abs(x) > 0.5));
    }
    assert.deepEqual(clipped.subarray(0, 600), full.subarray(0, 600));
    // Halfway through the release the same signal should be half as loud.
    const middle = clipped.length - 1 - MUSIC_HZ * 0.004;
    assert.equal(clipped[middle], (full[middle] ?? 0) / 2);
    assert.deepEqual(
      strike(full.length),
      full,
      'bar cut leaves the shared drum intact',
    );
  }
});

void test('each world has a playable eight-bar chart and a distinct swing and hook', () => {
  const hooks = new Set<string>();
  const swing = new Set<number>();
  for (const { id } of WORLDS) {
    const chart = CHARTS[id];
    const phrases = new Set(chart.bars.map(([, line]) => line));
    assert.ok(phrases.size >= 6, id + ' repeats the same phrase');
    assert.match(chart.kicks, /^x[x.]{7}$/, id);
    assert.match(chart.strums, /^[x.]{8}$/, id);
    assert.match(chart.bass, /^[1-9A-C.]{8}$/, id);
    hooks.add(chart.bars.map((bar) => bar[1]).join(''));
    swing.add(chart.swing);
    assert.equal(chart.bars.length, 8, id);
    for (const [root, line] of chart.bars) {
      assert.ok(root >= 1 && root <= 7);
      assert.match(line, /^[1-9A-C.-]{8}$/);
      assert.doesNotMatch(line, /(^|\.)-/);
    }
    assert.equal(stepTime(chart, 0), 0);
    assert.equal(stepTime(chart, 8), GATE.gap);
    assert.ok(
      Math.abs((stepTime(chart, 1) * 4) / GATE.gap - chart.swing) < 1e-8,
    );
    assert.ok(stepTime(chart, 1) >= stepTime(chart, 2) / 2);
  }
  assert.equal(hooks.size, WORLDS.length);
  assert.ok(swing.size >= 4);
});

void test('every gate and rebound downbeat stays locked to its recorded clock in a cut', () => {
  const s = createGame();
  assert.equal(scoreCue(s, 1), null);
  s.phase = 'flight';
  s.crew = boardingOrder(s.world, s.seed);
  const clock = (first: number, gap: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const elapsed = first + gap * i;
      if (s.wreck) s.wreck.time = elapsed;
      else s.phaseTime = elapsed;
      s.time = elapsed + 82;
      s.sceneTime = 200;
      const cue = scoreCue(s, 1);
      const slow = scoreCue(s, 0.7);
      if (!cue || !slow) assert.fail('Every playable beat needs a cue');
      const position = cue.offset / GATE.gap;
      assert.ok(Math.abs(position - Math.round(position)) < 1e-7);
      assert.ok(Math.abs(cue.speed * gap - GATE.gap) < 1e-7);
      assert.equal(slow.offset, cue.offset);
      assert.ok(Math.abs(slow.speed / cue.speed - 0.7) < 1e-7);
    }
  };
  clock(GATE.first, GATE.gap, 12);
  s.phase = 'landing';
  s.wreck = {
    bodies: [],
    time: 0,
    kicks: 0,
    abilityReady: true,
    abilityAge: 0,
    focusX: 0,
    focusY: 0,
    havoc: 0,
    bossHits: 0,
    caption: '',
    synergy: '',
    show: crashLineup(s.crew),
  };
  clock(RHYTHM.first, RHYTHM.gap, RHYTHM.count);
  s.failed = true;
  assert.equal(scoreCue(s, 1)?.section, 'failure');
  s.phase = 'results';
  assert.equal(scoreCue(s, 1), null);
});

void test('streaks and mayhem recruit the chorus while a missed catch drops the melody', () => {
  const s = createGame();
  s.phase = 'flight';
  let crew = boardingOrder(s.world, s.seed);
  s.crew = crew;
  const plain = scoreCue(s, 1);
  for (let n = 0; n < 3; n++) {
    s.phaseTime = GATE.first + GATE.gap * n;
    crew = passGate(crew, s.phaseTime, true, 0.5);
  }
  s.crew = crew;
  const triumph = scoreCue(s, 1);
  s.phaseTime += GATE.gap + GATE.grace + 0.01;
  s.crew = passGate(crew, s.phaseTime, false, 0);
  const stumble = scoreCue(s, 1);
  if (!plain || !triumph || !stumble) assert.fail('Missing a flight cue');
  assert.ok(triumph.crowd > plain.crowd + 0.6);
  assert.ok(stumble.hook < plain.hook / 2);
  assert.ok(stumble.crowd < triumph.crowd / 2);
  s.phase = 'landing';
  s.phaseTime = 0;
  const quiet = scoreCue(s, 1);
  s.havoc = 950;
  s.bossHits = 3;
  const loud = scoreCue(s, 1);
  if (!quiet || !loud) assert.fail('Missing a landing cue');
  assert.ok(loud.crowd > quiet.crowd);
});

void test('each arrangement keeps its attacks audible and loops cleanly in a bounded mono bank', () => {
  const signatures = new Set<string>();
  for (const { id } of WORLDS) {
    const parts = allocateScore((n) => new Float32Array(n));
    const score = writeScore(id, parts);
    let slices = 0;
    while (!score.next().done) slices++;
    assert.ok(slices >= 8);
    const stems = [parts.band, parts.hook, parts.crowd];
    const bytes = Object.values(parts).reduce(
      (sum, pcm) => sum + pcm.byteLength,
      0,
    );
    assert.ok(bytes < 2600 * 1024, id);
    for (const stem of stems) {
      assert.equal(stem.length, Math.round(GATE.gap * 8 * MUSIC_HZ), id);
      assert.equal(stem[0], 0, id);
      assert.equal(stem[stem.length - 1], 0, id);
      let energy = 0,
        peak = 0;
      for (const sample of stem) {
        energy += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      const rms = Math.sqrt(energy / stem.length);
      assert.ok(rms > 0.025 && rms < 0.105, id + ' rms ' + rms);
      assert.ok(peak > 0.08 && peak <= 0.46, id + ' peak ' + peak);
    }
    // Around Christmas the band plays a carol instead of its own tune.
    const chart = carol(CHARTS[id]);
    for (const [bar, [, line]] of chart.bars.entries()) {
      const start = Math.round(bar * GATE.gap * MUSIC_HZ);
      const kick = parts.band.subarray(
        start,
        start + Math.round(MUSIC_HZ * 0.06),
      );
      assert.ok(
        kick.some((sample) => Math.abs(sample) > 0.09),
        id,
      );
      // Measure after the initial envelope, before even a swung offbeat ends.
      for (let cell = 0; cell < line.length; cell++) {
        const key = line[cell];
        if (key === '.' || key === '-') continue;
        const at = start + Math.round(stepTime(chart, cell) * MUSIC_HZ);
        const onset = parts.hook.subarray(
          at + 0.015 * MUSIC_HZ,
          at + 0.095 * MUSIC_HZ,
        );
        const energy = onset.reduce((sum, x) => sum + x * x, 0);
        const rms = Math.sqrt(energy / onset.length);
        assert.ok(rms > 0.025, `${id} bar ${bar + 1} cell ${cell + 1}`);
      }
    }
    assert.ok(parts.failure.some((sample) => Math.abs(sample) > 0.08));
    assert.ok(parts.failure.length / MUSIC_HZ <= 2.2);
    signatures.add(createHash('sha256').update(parts.hook).digest('hex'));
  }
  assert.equal(signatures.size, WORLDS.length);
});

void test('the stampede gallop keeps sixteenth notes on the flight and slower rebound grids', () => {
  const flight = arcadeRate('stampede', 1, false);
  const rebound = arcadeRate('stampede', 1, true);
  assert.ok(Math.abs(flight * GATE.gap - rebound * RHYTHM.gap) < 1e-7);
  const lastStep = Math.round((6 * GATE.gap * ARCADE_SAMPLE_RATE) / 16);
  const sample = renderArcade('stampede');
  const tail = (sample.length - lastStep) / ARCADE_SAMPLE_RATE;
  assert.ok(tail > 0.28 && tail < 0.29);
});
