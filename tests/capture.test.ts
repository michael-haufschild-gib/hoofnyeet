import test from 'node:test';
import { buildRecording } from '../lib/game/session/session-view';
import assert from 'node:assert/strict';
import {
  createGame,
  act,
  stepGame,
  STEP,
  TRACK,
  type GameState,
} from '../lib/game/simulation';
import type { PonyOutfit } from '../lib/game/catalogue/cosmetics';
import { recordPose } from '../lib/game/session/capture';
import { INCIDENT_WINDOW } from '../lib/game/catalogue/escalation';
import { replayFrame } from '../lib/game/replay';

function takeoff() {
  const state = createGame();
  Object.assign(state, {
    phase: 'compression',
    phaseTime: TRACK.compressionTime,
    x: TRACK.trampoline,
  });
  stepGame(state);
  const frames: GameState[] = [];
  const renderer = { hat: 'helmet', ponyId: 'buttercup' } as const;
  return { state, frames, renderer, recordTime: 3 };
}

void test('a silent roll and noisy flap on the same tick share one exact post-input frame', () => {
  const c = takeoff();
  recordPose(c);
  c.state.events = [];
  stepGame(c.state);
  c.recordTime += STEP;
  act(c.state, 'secondary');
  assert.equal(c.state.events.length, 0);
  recordPose(c);
  const rolling = c.frames[1];
  assert.equal(rolling?.flipActive, true);
  assert.equal(rolling?.flaps, 3);
  act(c.state, 'primary');
  recordPose(c);
  assert.equal(c.frames.length, 2);
  assert.equal(replayFrame(c.frames, c.recordTime - 0.00001).flipActive, false);
  const onTime = replayFrame(c.frames, c.recordTime);
  assert.equal(onTime.flipActive, true);
  assert.equal(onTime.flaps, 2);
  assert.equal(onTime.flapPose, 0.45);
  assert.equal(rolling.flaps, 3);
  c.state.rings.push(2);
  assert.deepEqual(onTime.rings, []);
  assert.deepEqual(onTime.events, []);
  assert.equal(onTime.sceneTime, c.state.time);
});

void test('the results tick closes the actual landing and cannot insert a duplicate timestamp or a title sample', () => {
  const c = takeoff();
  c.state.phase = 'title';
  recordPose(c);
  assert.equal(c.frames.length, 0);
  c.state.phase = 'landing';
  c.state.phaseTime = 3;
  recordPose(c);
  c.recordTime += 0.2;
  c.state.time += 0.08;
  c.state.phase = 'results';
  c.state.phaseTime = 0;
  c.state.distance = 801;
  recordPose(c);
  recordPose(c);
  assert.equal(c.frames.length, 2);
  const end = c.frames[1];
  assert.equal(end?.phase, 'landing');
  assert.equal(end?.distance, 801);
  assert.equal(end?.phaseTime, 3.08);
  assert.equal(c.state.phase, 'results');
  assert.equal(c.state.phaseTime, 0);
});

void test('a storm of same-tick buttons cannot fill a rolling incident with duplicates', () => {
  const c = takeoff();
  for (let tick = 0; tick <= 60 * 120; tick++) {
    c.recordTime = tick / 120;
    c.state.time = tick / 120;
    if (tick % 4 === 0) {
      recordPose(c);
      recordPose(c);
      recordPose(c);
    }
  }
  const first = c.frames[0];
  assert.ok(first && first.time <= 60 - INCIDENT_WINDOW);
  assert.ok(first.time >= 60 - INCIDENT_WINDOW - 1 / 30);
  assert.ok(c.frames.length < 1400);
  assert.equal(c.frames[c.frames.length - 1]?.time, 60);
});

void test('a browser without structuredClone can save a replay and edit its copy without changing the next playback', () => {
  const c = takeoff();
  const renderer = { ...c.renderer, gentle: false, reduced: false };
  const captured = {
    ...c,
    renderer,
    recordedEvents: [{ kind: 'flap' as const, x: 3, y: 5, time: 3 }],
    attemptAppearance: undefined,
  };
  recordPose(captured);
  captured.recordTime += 1;
  captured.state.rings.push(1);
  recordPose(captured);
  const expected = buildRecording(captured);
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    'structuredClone',
  );
  if (!original)
    assert.fail('This runner must be able to compare a native clone');
  Reflect.deleteProperty(globalThis, 'structuredClone');
  try {
    const first = buildRecording(captured);
    assert.deepEqual(first, expected);
    assert.equal(first.duration, 1);
    const last = first.frames[1];
    if (!last) assert.fail('Lost the last frame');
    last.rings.length = 0;
    first.events.length = 0;
    assert.deepEqual(buildRecording(captured), expected);
    assert.deepEqual(captured.frames[1]?.rings, [1]);
  } finally {
    Object.defineProperty(globalThis, 'structuredClone', original);
  }
});

void test('one detached incident preserves the shared and changing parts of every captured pose', () => {
  const c = takeoff();
  const renderer = { ...c.renderer, gentle: false, reduced: false };
  const captured = {
    ...c,
    renderer,
    recordedEvents: [],
    attemptAppearance: undefined,
  };
  recordPose(captured);
  stepGame(captured.state);
  captured.recordTime += STEP;
  recordPose(captured);
  captured.state.rings.push(2);
  captured.recordTime += STEP;
  captured.renderer = { ...renderer };
  recordPose(captured);
  const { frames } = buildRecording(captured);
  const [first, second, last] = frames;
  if (!first || !second || !last)
    assert.fail('Expected all three captured frames');
  assert.equal(first.mod, second.mod);
  assert.notEqual(first.mod, captured.state.mod);
  assert.equal(first.equipment, last.equipment);
  assert.equal(first.crew, second.crew);
  assert.notEqual(first.crew, captured.state.crew);
  assert.deepEqual(first.rings, []);
  assert.deepEqual(last.rings, [2]);
  captured.state.equipment.push('wings');
  captured.state.rings.push(3);
  assert.deepEqual(first.equipment, []);
  assert.deepEqual(last.rings, [2]);
});

void test('input frames reuse stable costumes and keep same-tick changes out of prior poses', () => {
  const state = createGame();
  state.phase = 'flight';
  const renderer: PonyOutfit = { hat: 'party', ponyId: 'buttercup' };
  const frames: GameState[] = [];
  const cut = { state, renderer, frames, recordTime: 1 };
  recordPose(cut);
  cut.recordTime += STEP;
  recordPose(cut);
  const first = frames[0]?.outfit;
  assert.deepEqual(first, renderer);
  assert.notEqual(first, renderer);
  assert.equal(frames[1]?.outfit, first);
  renderer.hat = 'crown';
  recordPose(cut);
  cut.recordTime += STEP;
  renderer.ponyId = 'pistachio';
  recordPose(cut);
  cut.recordTime += STEP;
  recordPose(cut);
  const copy = structuredClone(frames);
  assert.deepEqual(
    copy.map((frame) => frame.outfit),
    [
      { hat: 'party', ponyId: 'buttercup' },
      { hat: 'crown', ponyId: 'buttercup' },
      { hat: 'crown', ponyId: 'pistachio' },
      { hat: 'crown', ponyId: 'pistachio' },
    ],
  );
  assert.equal(copy[2]?.outfit, copy[3]?.outfit);
  assert.notEqual(copy[2]?.outfit, frames[2]?.outfit);
});
