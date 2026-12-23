import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { eventCast } from '../lib/game/acts/casting';
import { clueAt } from '../lib/game/catalogue/crowd-goals';
import { newRun } from '../lib/game/run';
import { createClock, STEP, type GameState } from '../lib/game/simulation';
import { supportedStomp } from '../lib/game/catalogue/wreck';
import { replayFrame } from '../lib/game/replay';
import { recordPose } from '../lib/game/session/capture';
import { paceFor, sceneRate, stampScore } from '../lib/game/data/motion-clock';
import { drop } from './support/landing';

function landing(t: TestContext) {
  const { wreck, state } = drop({ version: 10, catches: 0 });
  t.after(() => wreck.dispose());
  for (let i = 0; i < 3000; i++) {
    wreck.step(STEP);
    if (wreck.elapsed < 7) continue;
    const frame = wreck.snapshot();
    if (supportedStomp(frame))
      return {
        ...state,
        phaseTime: frame.time,
        time: frame.time,
        wreck: frame,
      };
  }
  assert.fail('No supported landing');
}

const standard = { reduced: false, gentle: false };
function play(
  initial: ReturnType<typeof landing>,
  hz: number,
  style = standard,
) {
  const clock = createClock();
  const pace = paceFor(style);
  const state = { ...initial };
  const frames: GameState[] = [];
  const renderer = { ponyId: 'buttercup', hat: 'helmet' } as const;
  const recording = { state, frames, renderer, recordTime: 0 };
  let ticks = 0;
  recordPose(recording);
  const steps: number[] = [];
  for (let i = 0; i < hz * 2 && ticks < 120; i++) {
    clock.advance(
      state,
      1 / hz,
      (seconds) => {
        ticks++;
        if (ticks > 120) return;
        steps.push(seconds);
        recording.recordTime += seconds;
        stampScore(state, recording.recordTime);
        // Unseen ticks keep the last published collision, exactly as in
        // live play. Speed must never depend on the screen's refresh rate.
        if (ticks % 4 === 0) {
          state.wreck = {
            ...initial.wreck,
            time: initial.wreck.time + ticks * STEP,
          };
          recordPose(recording);
        }
      },
      pace,
    );
    state.wreck = { ...initial.wreck, time: initial.wreck.time + ticks * STEP };
  }
  return { frames, steps };
}

void test('the speed stays locked through the recorded pop then gives the visible joke a readable beat at any refresh rate', async (t) => {
  await initPhysics();
  const state = landing(t);
  const fast = play(state, 60, { ...standard, reduced: true });
  const soft = play(state, 15, { ...standard, gentle: true });
  const live = play(state, 120);
  assert.equal(live.steps.length, 120);
  assert.deepEqual(fast.steps, soft.steps);
  assert.deepEqual(fast.steps.slice(0, 46), live.steps.slice(0, 46));
  for (const hz of [15, 24, 30, 60, 90, 144])
    assert.deepEqual(play(state, hz).steps, live.steps);
  const span = live.steps.slice(46).reduce((a, b) => a + b, 0);
  assert.ok(span > 0.65 && span < 0.73, 'reveal duration ' + span);
  assert.ok(fast.steps.every((s) => s === STEP / sceneRate(state)));
  for (const cue of [0.91, 0.58, 0.38, 0.681, 0.561, 0.38]) {
    const whole = Math.floor(cue / STEP);
    const step = live.steps[whole];
    if (!step) assert.fail('No recorded tick');
    const time =
      live.steps.slice(0, whole).reduce((a, b) => a + b, 0) +
      (cue / STEP - whole) * step;
    const pose = replayFrame(live.frames, time);
    const w = pose.wreck;
    const strike = w?.show?.stomp?.strike;
    if (!w || !strike) assert.fail('Lost strike in replay');
    assert.ok(Math.abs(w.time - strike.at - cue) < 0.0016, String(cue));
    assert.equal(strike.points, state.wreck.show?.stomp?.strike?.points);
    assert.equal(pose.havoc, state.havoc);
    assert.equal(pose.distance, state.distance);
  }
});

void test('misses, legacy runs and missing or mismatched physical stamps keep their normal rate', async (t) => {
  await initPhysics();
  const initial = landing(t);
  const state = { ...initial, phaseTime: initial.phaseTime + 0.6 };
  const pace = paceFor(standard);
  assert.ok(pace(state) < sceneRate(state));
  const frame = state.wreck;
  const stomp = frame.show?.stomp;
  const stamp = supportedStomp(frame);
  if (!frame.carnage || !stamp || !stomp?.strike)
    assert.fail('Missing contact');
  const old = { ...stamp, at: stomp.strike.at - 0.02 };
  const stale = { ...frame, carnage: { ...frame.carnage, cues: [old] } };
  for (const s of [
    { ...state, failed: true },
    { ...state, reactive: false },
    { ...state, contentVersion: 9 },
    { ...state, wreck: null },
    { ...state, wreck: stale },
    { ...state, wreck: { ...frame, jumpMiss: 'early' as const } },
    { ...state, wreck: { ...frame, carnage: undefined } },
    { ...state, phaseTime: state.phaseTime + 1 },
  ])
    assert.equal(pace(s), sceneRate(s));
});

void test('a solved boss keeps the original reveal clock', async (t) => {
  await initPhysics();
  const state = landing(t);
  const run = newRun('tour', 71, false, undefined, 'standard', 'classic', 10);
  run.stage = 2;
  const show = state.wreck.show;
  if (!show) assert.fail('Missing stomp');
  const boss = {
    ...state,
    phaseTime: state.phaseTime + 0.6,
    bill: eventCast(run),
    boss: true,
    bossHits: 2,
    havoc: 600,
    wreck: { ...state.wreck, show: { ...show, bounces: 1, calls: 1 } },
  };
  assert.ok(clueAt(boss));
  assert.equal(paceFor(standard)(boss), sceneRate(boss));
});
