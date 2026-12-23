import test from 'node:test';
import assert from 'node:assert/strict';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { replayFrame } from '../lib/game/replay';
import { CrashWorld, initPhysics, type CrashFrame } from '../lib/game/crash';
import {
  act,
  createGame,
  startGame,
  stepGame,
  STEP,
  type GameState,
} from '../lib/game/simulation';
import { drop } from './support/landing';

const screens = [
  [320, 435, 76, 42],
  [390, 734, 84, 33],
  [768, 910, 62, 39],
  [915, 282, 66, 35],
  [1450, 740, 90, 39],
] as const;

void test('a shallow approach rolls through the last contact without a lens cut or a sliding road', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({
    version: 11,
    world: 'carnival',
    seed: 5753,
    finale: 'billiards',
    impact: { vx: 1106, vy: 242, disaster: 2 },
  });
  t.after(() => wreck.dispose());
  const dt = 3 * STEP;
  const approach: GameState = {
    ...state,
    phase: 'flight',
    phaseTime: 4,
    x: state.impactX - state.vx * dt,
    y: -state.vy * dt,
  };
  const cameras = screens.map(([width, height, top, bottom]) => {
    const shot = (s: GameState, prior: CameraFrame | null) =>
      frameGame(s, width, height, prior, dt, false, bottom, top);
    let last = shot(approach, null);
    return (pose: CrashFrame) => {
      const f = shot(state, last);
      const travel = pose.focusX - (last.followX ?? pose.focusX);
      const pan = f.x - last.x;
      const where = width + ' at ' + pose.time;
      assert.ok(
        Math.abs(pan - travel) <= Math.abs(travel) * 0.25 + 1e-6,
        where,
      );
      assert.ok(Math.abs(Math.log(f.zoom / last.zoom)) <= 1.81 * dt, where);
      assert.ok(
        f.ground <= last.ground && last.ground - f.ground < height * 0.009,
        where,
      );
      if (pose.time >= 1) assert.equal(f.ground, last.ground, where);
      last = f;
    };
  });
  let hits = 0;
  for (let i = 0; i < 24 / dt; i++) {
    const frame = wreck.snapshot();
    state.wreck = frame;
    for (const track of cameras) track(frame);
    if (frame.show?.stomp?.strike) hits++;
    if (frame.settled) break;
    for (let j = 0; j < 3; j++) {
      wreck.step(STEP);
      wreck.drain();
    }
  }
  assert.ok(hits > 4, 'checked the shoe and ensuing hold');
});

void test('a replay changes driver without dragging the scene across the distance between bodies', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({
    version: 11,
    ability: 'ghost',
    world: 'office',
  });
  t.after(() => wreck.dispose());
  let from = wreck.snapshot();
  for (let i = 0; i < 50; i++) {
    if (i === 1) wreck.action('primary');
    wreck.step(STEP);
    const next = wreck.snapshot();
    if (next.focusId !== from.focusId) break;
    from = next;
  }
  const to = wreck.snapshot();
  assert.notEqual(from.focusId, to.focusId);
  const frames = [
    { ...state, time: 0, wreck: from },
    { ...state, time: STEP, wreck: to },
  ];
  const former = to.bodies.find((b) => b.id === from.focusId);
  if (!former) assert.fail('the departing driver was lost on the transfer');
  for (const reduced of [false, true]) {
    const draw = (at: number, last: CameraFrame | null) =>
      frameGame(
        replayFrame(frames, at),
        390,
        734,
        last,
        STEP / 2,
        reduced,
        33,
        84,
      );
    const start = draw(0, null);
    const mid = draw(STEP / 2, start);
    const end = draw(STEP, mid);
    const stride = former.x - from.focusX;
    assert.ok(
      Math.abs(end.x - start.x - stride) < Math.abs(stride) * 0.25 + 1e-6,
    );
    assert.equal(end.followX, to.focusX);
    assert.equal(draw(STEP, end).x, end.x, 'no catch-up pan on a held image');
    assert.deepEqual(draw(0, null), start, 'seek back before possession');
  }
});

void test('a missed jump never restarts the road under a stationary shoe', async (t) => {
  await initPhysics();
  for (const miss of ['early', 'post'] as const) {
    const s = createGame();
    startGame(s);
    Object.assign(s, { seed: 81236, contentVersion: 11, reactive: true });
    let last: CameraFrame | null = null;
    const shot = () => frameGame(s, 390, 734, last, STEP * 3, false, 33, 84);
    for (let i = 0; i < 1600 && s.phase !== 'landing'; i++) {
      if (s.phase === 'runup') act(s, miss === 'early' ? 'special' : 'primary');
      stepGame(s);
      if (!s.jumpMiss && i % 3 === 0) last = shot();
    }
    assert.equal(s.jumpMiss, miss);
    const wreck = new CrashWorld(s);
    t.after(() => wreck.dispose());
    let holds = 0;
    for (let i = 0; i < 175; i++) {
      wreck.step(STEP);
      if (i % 3) continue;
      s.wreck = wreck.snapshot();
      const frame = shot();
      if (!last || last.followX === undefined)
        assert.fail('no prior runway mark');
      const stride = s.wreck.focusX - last.followX;
      if (s.wreck.show?.stomp?.strike && Math.abs(stride) < 1e-4) holds++;
      assert.ok(
        Math.abs(frame.x - last.x - stride) <= Math.abs(stride) * 0.2 + 1e-6,
      );
      last = frame;
    }
    assert.ok(holds > 5, miss + ' did not reach a stationary print');
  }
});

void test('an ejected face and hat have room to rebound at 30 fps in both phone orientations', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({
    version: 11,
    world: 'morgue',
    seed: 132,
    ability: 'eject',
    impact: { vx: 875, vy: 492, disaster: 2 },
  });
  t.after(() => wreck.dispose());
  const dt = STEP * 6;
  const cameras = [
    [915, 282, 66, 35, false],
    [568, 255, 77, 27, true],
    [320, 435, 76, 42, true],
  ] as const;
  const views = cameras.map(([width, height, hud, words, reduced]) => {
    let last: CameraFrame | null = null;
    return () => {
      const f = frameGame(
        state,
        width,
        height,
        last,
        dt,
        reduced,
        words,
        hud,
        175,
      );
      assert.ok(f.subjectTop >= hud - 0.001);
      if (last)
        assert.ok(
          Math.abs(Math.log(f.zoom / last.zoom)) <= 1.81 * dt,
          width + ' at ' + wreck.elapsed,
        );
      last = f;
    };
  });
  let rising = 0;
  for (let i = 0; i < 2400; i++) {
    if (i % 40 === 28) wreck.action(i % 80 === 28 ? 'primary' : 'secondary');
    wreck.step(STEP);
    wreck.drain();
    if (i % 6 !== 5) continue;
    const w = wreck.snapshot();
    state.wreck = w;
    for (const check of views) check();
    if (w.focusId === w.headId && (w.velocityY ?? 0) < -150) rising++;
    if (w.settled) break;
  }
  assert.ok(rising > 10);
});
