import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { GATE } from '../lib/game/catalogue/crew';
import { RHYTHM } from '../lib/game/catalogue/crash-show';
import { createGame } from '../lib/game/game-state';
import { studio } from './support/studio';

async function flightBand(t: TestContext) {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  return { audio, context, s };
}

for (const rate of [1, 2]) {
  void test(`the band stays together through flight, live bounces and curtain at ${rate}×`, async (t) => {
    const { audio, context, s } = await flightBand(t);
    audio.seekMusic(rate);
    const wreck = { time: 0, show: { bank: { state: 'live' } } };
    function watch(tempo: number) {
      audio.tick(s);
      for (let i = 0; i < 240; i++) {
        context.currentTime += 1 / 60;
        s.phaseTime += (tempo * rate) / 60;
        wreck.time = s.phaseTime;
        audio.tick(s);
      }
    }
    watch(0.94);
    assert.equal(context.starts.length, 3);
    assert.equal(context.starts[0]?.playbackRate.value, 0.94 * rate);
    s.phase = 'landing';
    s.phaseTime = 0;
    wreck.time = 0;
    Object.assign(s, { wreck });
    watch(0.94);
    const band = GATE.gap / RHYTHM.gap;
    assert.equal(context.starts.length, 6);
    assert.equal(context.starts[3]?.playbackRate.value, band * (0.94 * rate));
    wreck.show.bank.state = 'banked';
    watch(1);
    assert.equal(context.starts.length, 9);
    assert.equal(context.starts[6]?.playbackRate.value, band * rate);
    assert.equal(context.live().length, 3);
  });
}

void test('tiny impact freezes keep the same notes, a sustained freeze re-aligns once', async (t) => {
  const { audio, context, s } = await flightBand(t);
  audio.tick(s);
  s.hitStop = 0.1;
  context.currentTime += 0.025;
  audio.tick(s);
  assert.equal(context.starts.length, 3);
  context.currentTime += 0.08;
  audio.tick(s);
  s.hitStop = 0;
  audio.tick(s);
  assert.equal(context.starts.length, 6);
  assert.equal(context.starts[5]?.playbackRate.value, 0.94);
});

for (const rate of [1, 2]) {
  void test(`a device without a band keeps the recording in sync at ${rate}× through touchdown`, async (t) => {
    const { audio, context, tracks } = await studio();
    t.after(() => audio.dispose());
    const s = createGame();
    s.phase = 'flight';
    s.time = 7;
    context.declined = true;
    await audio.prepare([], s);
    tracks.length = 0;
    if (rate === 2) {
      s.sceneTime = 7;
      audio.seekMusic(rate);
    }
    const bank = { state: 'live' };
    for (let i = 0; i < 20; i++) {
      if (i === 10) {
        s.phase = 'landing';
        Object.assign(s, { wreck: { show: { bank } } });
      }
      audio.tick(s);
      await Promise.resolve();
      context.currentTime += 0.2;
      if (s.sceneTime !== undefined) s.sceneTime += 0.2 * 0.94 * rate;
      else s.time += 0.2 * 0.94;
    }
    assert.deepEqual(tracks, ['farm']);
    assert.equal(context.starts.length, 1);
    assert.equal(context.starts[0]?.offset, 7);
    assert.equal(context.starts[0]?.playbackRate.value, 0.94 * rate);
    bank.state = 'banked';
    audio.tick(s);
    await Promise.resolve();
    assert.equal(context.starts.length, 2);
    assert.equal(context.starts[1]?.playbackRate.value, rate);
    assert.equal(context.starts[1]?.offset, s.sceneTime ?? s.time);
  });
}

for (const declined of [true, false]) {
  void test(`idle results leave the ${declined ? 'standby' : 'local'} song running between menu actions, but a recorded cut stays synchronized`, async (t) => {
    const { audio, context } = await studio();
    t.after(() => audio.dispose());
    const s = createGame();
    s.phase = 'results';
    s.world = 'reef';
    s.time = 31;
    context.declined = declined;
    await audio.prepare([], s);
    audio.tick(s);
    await Promise.resolve();
    const voices = declined ? 1 : 3;
    assert.equal(context.starts.length, voices);
    context.currentTime += 1;
    audio.tick(s);
    await Promise.resolve();
    assert.equal(context.starts.length, voices);
    s.sceneTime = 12;
    audio.tick(s);
    await Promise.resolve();
    assert.equal(context.starts.length, voices * 2);
    audio.music = false;
    audio.music = true;
    delete s.sceneTime;
    audio.tick(s);
    await Promise.resolve();
    assert.equal(context.starts.length, voices * 3);
  });
}

for (const rate of [1, 2]) {
  void test(`changing horse speed does not pitch or restart the band at ${rate}×`, async (t) => {
    const { audio, context, s } = await flightBand(t);
    const film = { filmTime: 4, musicStart: 4 };
    Object.assign(s, film, { reactive: true });
    audio.seekMusic(rate);
    for (let i = 0; i < 180; i++) {
      context.currentTime = i / 60;
      const wall = 4 + (i / 60) * rate;
      const scene = 6 + ((i * i) / 3000) * rate;
      s.phaseTime = scene - 6;
      s.y = -160 * Math.sin(i / 45);
      if (rate === 2) Object.assign(s, { time: wall, sceneTime: scene });
      else Object.assign(s, { time: scene, filmTime: wall });
      audio.tick(s);
    }
    assert.equal(context.starts.length, 3);
    assert.equal(context.starts[0]?.playbackRate.value, rate);
    s.phase = 'landing';
    s.phaseTime = 0;
    Object.assign(s, { musicStart: 4 + (179 / 60) * rate });
    audio.tick(s);
    assert.equal(context.starts.length, 6);
    assert.equal(
      context.starts[3]?.playbackRate.value,
      (GATE.gap / RHYTHM.gap) * rate,
    );
  });
}

void test('the low-memory recording follows real play time across slowdown and impact', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  context.declined = true;
  const s = createGame();
  Object.assign(s, {
    reactive: true,
    phase: 'flight',
    filmTime: 3.25,
    time: 6.5,
  });
  await audio.prepare([], s);
  for (let i = 0; i < 31; i++) {
    if (i === 16) s.phase = 'landing';
    context.currentTime = i / 10;
    Object.assign(s, { filmTime: 3.25 + i / 10, time: 6.5 + i * 0.19 });
    audio.tick(s);
    await Promise.resolve();
  }
  assert.equal(context.starts.length, 1);
  assert.equal(context.starts[0]?.offset, 3.25);
  assert.equal(context.starts[0]?.playbackRate.value, 1);
});
