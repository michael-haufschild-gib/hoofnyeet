import test from 'node:test';
import assert from 'node:assert/strict';
import { drop } from './support/landing';
import { initPhysics } from '../lib/game/crash';
import { RELICS } from '../lib/game/catalogue/relics';
import { WORLDS } from '../lib/game/content';
import {
  createGame,
  act,
  applyCrashFrame,
  stepGame,
  STEP,
  type GameState,
  type Action,
} from '../lib/game/simulation';
import { home } from '../lib/game/special/moves';
import { specialPad } from '../lib/game/special/pad';
import { voice } from '../lib/game/special/bank';
import { bookSpecial, performanceAt } from '../lib/game/special/repertory';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import { stampScore } from '../lib/game/data/motion-clock';
import { playEventSounds } from '../lib/game/audio/samples';

type Live = ReturnType<typeof drop>;
function next({ state, wreck }: Live) {
  stepGame(state);
  wreck.step(STEP);
  applyCrashFrame(state, wreck.snapshot());
}
function pad(s: GameState) {
  const view = specialPad(s);
  if (!view) assert.fail('Missing pad on ' + s.phase);
  return view;
}
function verify(live: Live, move: number) {
  const { wreck, state } = live;
  const before = live.wreck.snapshot();
  const available = pad(state);
  assert.equal(available.move, move);
  assert.equal(available.label, 'SPLAT');
  wreck.action('special');
  wreck.action('special');
  assert.deepEqual(wreck.snapshot(), before);
  next(live);
  const cue = state.special?.cue;
  if (!cue) assert.fail('No wreck performance');
  assert.equal(cue.stage, 'ground');
  assert.equal(cue.move, move);
  assert.equal(cue.body, before.focusId);
  assert.equal(pad(state).use, available.use + 1);
  assert.equal(state.wreck?.show?.bounces, before.show?.bounces);
  assert.equal(state.wreck?.show?.calls, before.show?.calls);
  assert.equal(
    state.wreck?.show?.antics?.punches,
    before.show?.antics?.punches,
  );
  assert.equal(state.wreck?.show?.antics?.farts, before.show?.antics?.farts);
  const sound = state.events.filter((e) => e.sound === voice(move));
  assert.equal(sound.length, 1);
  return cue;
}

void test('every world can play all four ground acts without taking either of the two earlier acts', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    await bookSpecial(id);
    const live = drop({ version: 11, world: id, boss: true });
    try {
      const { state, wreck } = live;
      next(live);
      const number = home(id, 'ground');
      const cue = verify(live, number);
      assert.equal(cue.dx, 0.6);
      assert.equal(cue.dy, -0.9);
      assert.equal(performanceAt(state)?.row.cue.move, number);
      const take = state.events.find((e) => e.sound === voice(number));
      if (!take) assert.fail('Missing live effect');
      const sounds: string[] = [];
      playEventSounds(take, (id) => sounds.push(id));
      assert.deepEqual(sounds, [voice(number)]);
      assert.deepEqual(eventAudio(take), sounds);
      for (const n of [58, 59, 60, number]) {
        const prior = state.special?.cue;
        assert.equal(pad(state).move, n);
        wreck.action('special');
        next(live);
        assert.equal(state.special?.cue?.move, n);
        assert.notEqual(state.special?.cue, prior);
        assert.equal(performanceAt(state)?.row.cue.move, n);
      }
    } finally {
      live.wreck.dispose();
    }
  }
});

void test('a punch, a fart or a switch can steer the very next SPLAT', async () => {
  await initPhysics();
  for (const [sequence, expected] of [
    ['L', 58],
    ['R', 59],
    ['LR', 60],
    ['RL', 60],
  ] as const) {
    const live = drop({ version: 11 });
    const { state, wreck } = live;
    try {
      next(live);
      verify(live, 3);
      for (const key of sequence) {
        const action = key === 'L' ? 'primary' : 'secondary';
        wreck.action(action);
        next(live);
      }
      const move = verify(live, expected);
      assert.equal(move.side, sequence.endsWith('L') ? 'primary' : 'secondary');
      assert.equal(move.dx, move.side === 'primary' ? -0.6 : 0.6);
      assert.equal(move.dy, move.side === 'primary' ? -0.9 : 0.9);
      assert.notEqual(pad(state).move, expected);
    } finally {
      wreck.dispose();
    }
  }
});

void test('possession at the instant of input selects the physical target. A later camera transfer leaves the original act alone', async () => {
  await initPhysics();
  await bookSpecial('farm');
  const live = drop({ version: 11 });
  const { state, wreck } = live;
  try {
    next(live);
    wreck.possess(wreck.head);
    const cue = verify(live, 3);
    assert.equal(cue.body, wreck.head.handle);
    wreck.possess(wreck.torso);
    next(live);
    assert.equal(performanceAt(state)?.body, wreck.head.handle);
    assert.equal(wreck.focus.handle, wreck.torso.handle);
    assert.notEqual(wreck.head.handle, wreck.torso.handle);
  } finally {
    wreck.dispose();
  }
});

void test('a simultaneous side press keeps its charge, direction and normal prize on every equipped power', async () => {
  await initPhysics();
  for (const { ability } of RELICS) {
    if (!ability) continue;
    for (const key of ['primary', 'secondary'] as Action[]) {
      const live = drop({ version: 11, ability });
      const plain = drop({ version: 11, ability });
      try {
        for (const pair of [live, plain]) next(pair);
        live.wreck.action('special');
        for (const pair of [live, plain]) pair.wreck.action(key);
        assert.deepEqual(live.wreck.snapshot(), plain.wreck.snapshot());
        next(live);
        const cue = live.state.special?.cue;
        assert.equal(cue?.side, key, ability);
        assert.equal(cue?.dx, key === 'secondary' ? 1.2 : 0);
        assert.equal(cue?.dy, key === 'primary' ? -1.8 : 0);
        const paid = plain.wreck.snapshot();
        assert.equal(live.wreck.snapshot().kicks, paid.kicks);
        assert.equal(
          live.wreck.snapshot().show?.bank?.paid,
          paid.show?.bank?.paid,
        );
      } finally {
        live.wreck.dispose();
        plain.wreck.dispose();
      }
    }
  }
});

void test('the shoe has exclusive ownership from windup through the final pose', async () => {
  await initPhysics();
  const live = drop({ version: 11 });
  try {
    const { state, wreck } = live;
    for (let i = 0; i < 2100 && !state.wreck?.show?.stomp; i++) next(live);
    assert.ok(state.wreck?.show?.stomp);
    for (let i = 0; i < 230 && !state.wreck?.settled; i++) {
      wreck.action('special');
      next(live);
      assert.equal(specialPad(state), undefined);
      assert.equal(performanceAt(state), undefined);
      assert.equal(state.special, undefined);
    }
    assert.equal(wreck.snapshot().settled, true);
  } finally {
    live.wreck.dispose();
  }
});

void test('a normal missed jump and vintage recordings cannot start an act on the ground', async () => {
  await initPhysics();
  for (const version of [7, 8, 9, 10, 11]) {
    const live = drop({ version });
    try {
      if (version === 11) live.state.failed = true;
      live.wreck.action('special');
      live.wreck.step(STEP);
      assert.equal(live.state.special, undefined);
      assert.equal(specialPad(live.state), undefined);
    } finally {
      live.wreck.dispose();
    }
  }
});

void test('the one-second soundtrack stays locked to the picture even if the solver is running nearly twice as fast', async () => {
  await bookSpecial('farm');
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    contentVersion: 11,
    reactive: true,
    launched: true,
    x: 12000,
    y: -1700,
    vx: 410,
    vy: -12,
  });
  act(s, 'special');
  stepGame(s);
  stampScore(s, 200);
  const receipt = s.special;
  for (let n = 1; n <= 120; n++) {
    stepGame(s);
    stampScore(s, 200 + (n * STEP) / 1.9);
  }
  assert.equal(s.special, receipt);
  assert.ok(Math.abs((performanceAt(s)?.ms ?? 0) - 1000 / 1.9) < 1e-6);
});
