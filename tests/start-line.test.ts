import assert from 'node:assert/strict';
import test from 'node:test';
import { BENT_LEG, heel, LEG_HIPS, LEG_SIZE } from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import { gaitTrack } from '../lib/game/art/spine/gait';
import { sceneRate } from '../lib/game/data/motion-clock';
import { replayFrame } from '../lib/game/replay';
import {
  act,
  createClock,
  createGame,
  startGame,
  stepGame,
  TRACK,
  type GameState,
} from '../lib/game/simulation';

function lesson(skip = 0) {
  const s = createGame();
  startGame(s);
  s.reactive = true;
  s.firstRun = 'waiting';
  s.phaseTime = skip;
  return s;
}

// Compare heels relative to the torso, including the body tilt and a knee
// changing paintings. Exclude camera motion and the pony's forward travel.
function heels(s: GameState) {
  const p = ponyPose(s, s.sceneTime ?? s.time);
  const c = Math.cos(p.bodyAngle),
    sn = Math.sin(p.bodyAngle);
  return LEG_HIPS.map(({ x, y }, i) => {
    const a = p.legs[i];
    if (a === undefined) assert.fail('Missing leg ' + i);
    const reach = heel(p.folded & (1 << i) ? BENT_LEG : LEG_SIZE);
    const dx = x - reach * Math.sin(a),
      dy = y + reach * Math.cos(a);
    return { x: c * dx - sn * dy, y: sn * dx + c * dy };
  });
}

function travel(from: ReturnType<typeof heels>, s: GameState) {
  return Math.max(
    ...heels(s).map((p, i) => {
      const q = from[i];
      if (!q) assert.fail('Missing heel ' + i);
      return Math.hypot(p.x - q.x, p.y - q.y);
    }),
  );
}

void test('GO lets the waiting pony settle from the last count without snapping a foreleg', () => {
  for (const skip of [0, 1.45]) {
    const s = lesson(skip);
    let before = heels(s);
    while (s.phase === 'countdown') {
      before = heels(s);
      stepGame(s);
    }
    assert.ok(travel(before, s) < 6, 'count into paw');
    assert.equal(s.phase, 'runup');
    const start = heels(s);
    for (let i = 0; i < 36; i++) {
      const prev = heels(s);
      stepGame(s);
      assert.ok(travel(prev, s) < 9, 'paw on tick ' + i);
    }
    assert.ok(travel(start, s) > 12);
    assert.equal(s.x, TRACK.start);
    assert.equal(s.phaseTime, 0);
  }
});

void test('RUN picks up the exact waiting stride even during the taunt or a short count', () => {
  for (const skip of [0, 1.45]) {
    for (const at of [0, 2.28, 3.68, 4.7]) {
      const s = lesson(skip);
      while (s.phase === 'countdown' || s.time < at) stepGame(s);
      const held = gaitTrack(s, s.time);
      const before = heels(s);
      act(s, 'primary');
      assert.deepEqual(gaitTrack(s, s.time), held, 'first RUN at ' + s.time);
      for (let i = 0; i < 32; i++) {
        const prev = heels(s);
        stepGame(s);
        assert.ok(travel(prev, s) < 12, 'first stride on tick ' + i);
        if (i === 8) {
          const p = ponyPose(s, s.time);
          const replay = { ...s, time: 789, sceneTime: s.time, paused: true };
          assert.deepEqual(ponyPose(replay, s.time), p);
          const jump = { ...s, events: [] };
          act(jump, 'secondary');
          assert.ok(travel(heels(s), jump) < 0.01);
        }
      }
      assert.ok(travel(before, s) > 20);
      assert.deepEqual(
        gaitTrack(s, s.time),
        gaitTrack({ ...createGame(), phase: 'runup', x: s.x }, s.time),
      );
    }
  }
});

void test('on a slow display a quick RUN at GO keeps the first push readable', () => {
  for (const hz of [15, 30, 60, 120]) {
    const s = lesson();
    const clock = createClock();
    const frame = () => clock.advance(s, 1 / hz, undefined, sceneRate);
    let last = heels(s);
    while (s.phase === 'countdown') {
      last = heels(s);
      frame();
    }
    assert.ok(travel(last, s) < 22, 'GO at ' + hz);
    const go = heels(s);
    act(s, 'primary');
    frame();
    assert.ok(travel(go, s) < 30, 'RUN at ' + hz);
    assert.ok(s.x > TRACK.start);
    while (s.phaseTime < 0.18) frame();
    assert.ok(travel(go, s) > 20);
  }
});

void test('pressing RUN on the GO tick strides as promptly as a queued press', () => {
  const s = lesson(),
    queued = lesson();
  act(queued, 'primary');
  while (s.phase === 'countdown') {
    stepGame(s);
    stepGame(queued);
  }
  act(s, 'primary');
  act(queued, 'primary');
  for (let tick = 0; tick < 22; tick++) {
    stepGame(s);
    stepGame(queued);
    assert.deepEqual(ponyPose(s, s.time), ponyPose(queued, queued.time));
  }
});

void test('saving a jump keeps the last airborne pose through every early RUN window', () => {
  for (const waiting of [false, true]) {
    const hop = lesson();
    hop.contentVersion = 10;
    if (!waiting) delete hop.firstRun;
    while (hop.phase === 'countdown' || (waiting && hop.time < 3.68))
      stepGame(hop);
    const from = heels(hop);
    act(hop, 'secondary');
    assert.ok(travel(from, hop) < 0.01, 'standing JUMP');
    while (hop.phase === 'approach') {
      const s = { ...hop, events: [] };
      const before = heels(s);
      const p = ponyPose(s, s.time);
      act(s, 'primary');
      const after = ponyPose(s, s.time);
      assert.ok(travel(before, s) < 0.01, 'rescue at ' + hop.phaseTime);
      assert.equal(after.folded, p.folded);
      assert.ok(Math.abs(after.headAngle - p.headAngle) < 1e-5);
      assert.ok(Math.abs(after.tailAngle - p.tailAngle) < 1e-5);
      for (let tick = 0; tick < 26; tick++) {
        const prev = heels(s);
        stepGame(s);
        assert.ok(
          travel(prev, s) < 12,
          'recoil from ' + hop.phaseTime + ' on tick ' + tick,
        );
      }
      stepGame(hop);
    }
    assert.equal(hop.jumpMiss, 'early');
  }
});

void test('a rescued jump joins the moving vault before the approaching bed at every display rate', () => {
  for (const hz of [15, 30, 60, 120]) {
    const s = lesson(1.45);
    s.contentVersion = 10;
    const clock = createClock();
    const frame = () => clock.advance(s, 1 / hz, undefined, sceneRate);
    while (s.phase === 'countdown') frame();
    act(s, 'secondary');
    while (s.phaseTime < 0.22) frame();
    const before = heels(s);
    act(s, 'primary');
    const save = s.phaseTime;
    frame();
    assert.ok(travel(before, s) < 32, 'rescue at ' + hz);
    const replay = { ...s, paused: true, sceneTime: s.time, time: 50 };
    const after = ponyPose(s, s.time);
    while (s.phaseTime < save + 0.26) frame();
    assert.ok(travel(before, s) > 18, 'joined vault');
    assert.deepEqual(ponyPose(replay, replay.sceneTime), after);
    while (s.phase === 'approach') frame();
    assert.equal(s.phase, 'compression');
    assert.equal(s.quality, 1);
  }
});

void test('scrubbing up to a rescue never borrows the new push from the next recorded pose', () => {
  for (const ticks of [4, 26, 64]) {
    const s = lesson();
    s.contentVersion = 10;
    while (s.phase === 'countdown') stepGame(s);
    act(s, 'secondary');
    for (let i = 0; i < ticks; i++) stepGame(s);
    const first = { ...s, sceneTime: s.time, time: 1 };
    stepGame(s);
    stepGame(s);
    const mid = { ...s };
    stepGame(s);
    stepGame(s);
    act(s, 'primary');
    const saved = { ...s, sceneTime: s.time, time: 1.025 };
    const sample = replayFrame([first, saved], 1.0125);
    const drift = travel(heels(mid), sample);
    assert.ok(drift < 0.001, 'heel drift ' + drift + ' at tick ' + ticks);
    assert.ok(Math.abs(sample.vy - mid.vy) < 1e-6);
    assert.equal(sample.vx, mid.vx);
    assert.equal(replayFrame([first, saved], saved.time).vx, s.vx);
  }
});
