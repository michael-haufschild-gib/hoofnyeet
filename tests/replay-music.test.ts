import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, type GameState } from '../lib/game/game-state';
import { Playhead } from '../lib/game/playback/player';
import { createTimeline, PLAYBACK_SPEEDS } from '../lib/game/playback/timeline';
import { studio } from './support/studio';

function runup(): GameState {
  return {
    ...createGame(),
    phase: 'runup',
    time: 7,
    sceneTime: 5,
    phaseTime: 2,
    speed: 249,
    x: 116,
  };
}

async function shoes() {
  const { audio, context } = await studio();
  audio.music = false;
  Object.assign(audio, { buffers: new Map([['gallop', { duration: 0.05 }]]) });
  return { audio, context };
}

void test('recorded hoofbeats cover the same strides across all playback speeds and refresh rates', async () => {
  const { audio, context } = await shoes();
  const first = runup();
  const last = { ...first, x: 365, time: 8, sceneTime: 6, phaseTime: 3 };
  const timeline = createTimeline([first, last], []);
  for (const fps of [30, 60]) {
    for (const speed of PLAYBACK_SPEEDS) {
      const head = new Playhead(timeline);
      head.setSpeed(speed);
      audio.reset();
      audio.seekMusic(speed);
      const before = context.starts.length;
      for (let tick = 0; tick < fps / speed; tick++) {
        context.currentTime += 1 / fps;
        head.advance(1 / fps, () => {});
        audio.tick(head.sample);
      }
      const hits = context.starts.slice(before);
      assert.equal(hits.length, 8, `${speed}× at ${fps} fps`);
      assert.equal(hits[0]?.playbackRate.value, 1 + first.speed / 800);
    }
  }
  audio.dispose();
});

void test('live hoofbeats keep their native audio clock through slow and skipped pictures', async () => {
  const { audio, context } = await shoes();
  const s = runup();
  delete s.sceneTime;
  s.speed = 272;
  audio.tick(s);
  s.x += 100;
  context.currentTime += 34 / s.speed;
  audio.tick(s);
  assert.equal(context.starts.length, 1);
  context.currentTime += 0.001;
  audio.tick(s);
  context.currentTime += 1;
  audio.tick(s);
  assert.equal(context.starts.length, 3);
  assert.equal(context.starts[2]?.playbackRate.value, 1.34);
  audio.dispose();
});

void test('recorded approach music follows the scene through delayed startup, speed changes and flight', async () => {
  const { audio, context, tracks } = await studio();
  const s = runup();
  audio.effects = false;
  await audio.prepare([], s);
  assert.ok(tracks.includes('gallop'));
  tracks.length = 0;
  audio.seekMusic(0.75);
  s.sceneTime = 31.5;
  audio.tick(s);
  context.currentTime += 0.4;
  s.sceneTime += 0.3;
  audio.tick(s);
  await Promise.resolve();
  assert.deepEqual(tracks, ['farm']);
  const pickup = context.live()[0];
  if (!pickup) assert.fail('missing approach music');
  assert.equal(pickup.playbackRate.value, 0.75);
  assert.ok(Math.abs(pickup.offset - 1.8) < 1e-7);
  for (const phase of ['approach', 'compression'] as const) {
    s.phase = phase;
    context.currentTime += 0.2;
    s.sceneTime += 0.15;
    s.phaseTime = 0;
    audio.tick(s);
  }
  await Promise.resolve();
  assert.equal(context.starts.length, 1);
  audio.seekMusic(2);
  audio.tick(s);
  await Promise.resolve();
  const faster = context.starts[1];
  if (!faster) assert.fail('missing faster approach music');
  assert.equal(faster.playbackRate.value, 2);
  assert.ok(Math.abs(faster.offset - 2.1) < 1e-7);
  s.phase = 'flight';
  audio.tick(s);
  assert.equal(context.starts.length, 5);
  for (const part of context.starts.slice(2)) {
    assert.equal(part.playbackRate.value, 2 * 0.94);
    assert.equal(part.at, context.currentTime + 256 / context.sampleRate);
  }
  audio.dispose();
});

void test('a full speed clip opens with one flare and one footfall before its world track', async () => {
  const { audio, context } = await studio();
  const hoof = { duration: 0.075 };
  Object.assign(audio, { buffers: new Map([['gallop', hoof]]) });
  const s = runup();
  const opening = {
    kind: 'weather',
    sound: 'foley-flare',
    x: s.x,
    y: 0,
  } as const;
  await audio.prepare([opening], s);
  audio.event(opening);
  audio.tick(s);
  audio.tick(s);
  await Promise.resolve();
  assert.equal(context.starts.length, 3);
  assert.equal(context.starts[0]?.buffer?.sampleRate, 22050);
  assert.equal(context.starts[1]?.buffer, hoof);
  assert.equal(context.starts[2]?.loop, true);
  assert.equal(context.starts[2]?.offset, s.sceneTime);
  assert.equal(context.starts[2]?.playbackRate.value, 1);
  audio.dispose();
});

void test('a delayed decode cannot restore a stale replay rate after a fresh countdown', async () => {
  const { audio, context } = await studio();
  audio.effects = false;
  audio.seekMusic(0.25);
  audio.tick(runup());
  audio.reset();
  const live = createGame();
  live.phase = 'countdown';
  live.phaseTime = 1.45;
  audio.tick(live);
  context.currentTime += 0.5;
  await Promise.resolve();
  assert.equal(context.starts.length, 1);
  assert.equal(context.starts[0]?.offset, 0);
  assert.equal(context.starts[0]?.playbackRate.value, 1);
  audio.dispose();
});

void test('a stalled replay frame brings the approach music back into phase once', async () => {
  const { audio, context } = await studio();
  const s = runup();
  audio.effects = false;
  audio.seekMusic(0.5);
  audio.tick(s);
  await Promise.resolve();
  context.currentTime += 1;
  s.sceneTime = 5.05;
  audio.tick(s);
  await Promise.resolve();
  assert.equal(context.starts.length, 2);
  assert.equal(context.starts[1]?.offset, 5.05);
  context.currentTime += 0.2;
  s.sceneTime = 5.15;
  audio.tick(s);
  await Promise.resolve();
  assert.equal(context.live().length, 1);
  assert.equal(context.starts.length, 2);
  audio.dispose();
});
