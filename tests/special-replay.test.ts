import { gallopToStar } from './support/takeoff';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ponyPose } from '../lib/game/art/pose';
import { casting } from '../lib/game/acts/casting';
import { modifiers } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { sceneRate, stampScore } from '../lib/game/data/motion-clock';
import { replayFrame } from '../lib/game/replay';
import { recordPose } from '../lib/game/session/capture';
import {
  act,
  applyCrashFrame,
  createGame,
  stepGame,
  STEP,
  type GameState,
} from '../lib/game/simulation';
import { bookSpecial, performanceAt } from '../lib/game/special/repertory';
import { drop } from './support/landing';

function capture() {
  const renderer = { hat: 'helmet', ponyId: 'buttercup' } as const;
  const frames: GameState[] = [];
  const expected = new Map<number, ReturnType<typeof snapshot>>();
  let clock = 0;
  return {
    frames,
    save(state: GameState) {
      clock += STEP / sceneRate(state);
      stampScore(state, clock);
      recordPose({ state, renderer, frames, recordTime: clock });
      expected.set(clock, snapshot(state));
    },
    rewind() {
      const saved = structuredClone(frames);
      for (let i = saved.length - 1; i >= 0; --i) {
        const frame = saved[i];
        if (!frame) assert.fail('Missing pose');
        const s = replayFrame(saved, frame.time);
        assert.deepEqual(snapshot(s), expected.get(frame.time));
        const before = saved[i - 1];
        if (!before) continue;
        const half = replayFrame(saved, (frame.time + before.time) / 2);
        assert.deepEqual(half.special, before.special);
        assert.deepEqual(
          half.wreck?.carnage?.wound,
          before.wreck?.carnage?.wound,
        );
        assert.deepEqual(
          half.wreck?.carnage?.spill,
          before.wreck?.carnage?.spill,
        );
      }
    },
  };
}

function snapshot(s: GameState) {
  const motion = performanceAt(s);
  const wreck = s.wreck;
  return structuredClone({
    receipt: s.special,
    track: motion?.row.track,
    playhead: motion?.ms,
    time: wreck?.time,
    strike: wreck?.show?.stomp?.strike?.at,
    wound: wreck?.carnage?.wound,
    spill: wreck?.carnage?.spill,
  });
}

void test('a second YEET rattles the head and tail without shifting takeoff, then five fast STUNT presses scrub backward', async () => {
  await bookSpecial('farm');
  const s = createGame();
  Object.assign(s, {
    world: 'farm',
    phase: 'runup',
    reactive: true,
    contentVersion: 11,
    mod: modifiers([], 'farm'),
    firstRun: true,
    bill: casting(421, 0, 11),
  });
  gallopToStar(s);
  act(s, 'special');
  stepGame(s);
  assert.equal(String(s.phase), 'approach');
  const original = structuredClone(s);
  const tape = capture();
  let taps = 0;
  let beats = 0;
  for (let tick = 0; tick < 800; tick++) {
    if (
      (s.phase === 'approach' || s.phase === 'compression') &&
      tick % 19 === 0
    ) {
      const steady = ponyPose(s, s.time);
      const still = ponyPose(s, s.time, true);
      act(s, 'special');
      const kicked = ponyPose(s, s.time);
      assert.ok(Math.abs(kicked.tailAngle - steady.tailAngle) > 0.8);
      assert.ok(Math.abs(kicked.headY - steady.headY) > 8);
      assert.deepEqual(ponyPose(s, s.time, true), still);
      assert.equal(s.special?.armedAt, original.special?.armedAt);
      taps++;
    }
    if (s.phase === 'flight') {
      if (beats === 0) {
        assert.equal(original.phase, 'flight');
        assert.equal(s.vx, original.vx);
        assert.equal(s.vy, original.vy);
        stampScore(original, s.filmTime ?? 0);
        assert.deepEqual(s.special, original.special);
      }
      if (beats % 17 === 6) act(s, 'special');
      if (++beats === 90) break;
    }
    if (original.phase !== 'flight') stepGame(original);
    stepGame(s);
    tape.save(s);
  }
  assert.ok(taps > 1);
  assert.equal(s.special?.use, 6);
  tape.rewind();
});

void test('seek across a changing target, every damage threshold, the flying pieces and the moment of impact', async () => {
  await Promise.all([initPhysics(), bookSpecial('farm')]);
  const { state, wreck } = drop({ version: 11 });
  if (!state.bill) assert.fail('Missing performance');
  state.bill = { ...state.bill, wipeout: 'pilot' };
  const tape = capture();
  const tiers = new Set<number>();
  const moves = new Set<number>();
  let strike = false;
  try {
    for (let i = 0; i < 2900; i++) {
      if (i % 33 === 14) wreck.action(i % 66 === 14 ? 'primary' : 'secondary');
      if (i % 99 === 7) wreck.action('special');
      stepGame(state);
      wreck.step(STEP);
      const w = wreck.snapshot();
      applyCrashFrame(state, w);
      const cut = w.carnage?.wound;
      if (cut) tiers.add(cut.tier);
      if (state.special?.cue) moves.add(state.special.cue.move);
      tape.save(state);
      if (w.show?.stomp?.strike) {
        strike = true;
        assert.equal(w.carnage?.spill?.pieces.length, 7);
        break;
      }
    }
    assert.equal(moves.size, 4);
    assert.deepEqual([...tiers], [1, 2, 3, 4]);
    assert.equal(strike, true);
    tape.rewind();
  } finally {
    wreck.dispose();
  }
});
