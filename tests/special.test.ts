import { gallopToStar } from './support/takeoff';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS, modifiers, type WorldId } from '../lib/game/content';
import {
  act,
  createGame,
  PHYSICS,
  startGame,
  STEP,
  stepGame,
  TRACK,
  type Control,
  type GameState,
} from '../lib/game/simulation';
import { newRoutine } from '../lib/game/routine';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { specialPad } from '../lib/game/special/pad';
import { home } from '../lib/game/special/moves';
import { voice } from '../lib/game/special/bank';
import { bookSpecial, performanceAt } from '../lib/game/special/repertory';
import { openSky } from './support/road';

function runway(world: WorldId = 'farm', version = 11) {
  const state = createGame();
  Object.assign(state, {
    world,
    phase: 'runup',
    reactive: true,
    contentVersion: version,
    mod: modifiers([], world),
    firstRun: true,
  });
  return state;
}
function until(state: GameState, phase: GameState['phase']) {
  for (let i = 0; i < 768 && state.phase !== phase; i++) stepGame(state);
  assert.equal(state.phase, phase);
}
function launch(input: Control[]) {
  const s = runway();
  gallopToStar(s);
  for (const key of input) act(s, key);
  until(s, 'flight');
  return s;
}
function fired(s: GameState, n: number) {
  const cue = s.special?.cue;
  if (!cue) assert.fail('No move ' + n);
  assert.equal(cue.move, n);
  assert.equal(s.events.filter((e) => e.sound === voice(n)).length, 1);
  assert.ok(cue.seed > 0);
  return cue;
}
function specialPending(state: GameState) {
  return state.special?.pending;
}
function scene(s: GameState) {
  const pad = specialPad(s);
  if (!pad) assert.fail(s.phase);
  return pad;
}

void test('YEET jumps on the first press at the star and a held key never repeats itself in flight', () => {
  const s = runway();
  gallopToStar(s);
  const at = s.time;
  act(s, 'special');
  act(s, 'special');
  stepGame(s);
  assert.equal(s.phase, 'approach');
  assert.equal(s.special?.armedAt, at);
  assert.equal(scene(s).label, 'YEET');
  until(s, 'flight');
  fired(s, 1);
  assert.equal(scene(s).label, 'STUNT');
  assert.equal(s.special?.cue?.armedAt, at);
  assert.equal(scene(s).move, 2);
  act(s, 'special', true);
  stepGame(s);
  assert.equal(scene(s).use, 1);
  act(s, 'special');
  stepGame(s);
  fired(s, 2);
  assert.equal(scene(s).use, 2);
  startGame(s);
  assert.equal(s.special, undefined);
});

void test('all orders of a simultaneous ordinary jump and YEET share a single contact and launch', () => {
  const plain = launch(['primary', 'secondary']);
  assert.equal(plain.special, undefined);
  for (const keys of [
    ['primary', 'special'],
    ['special', 'primary'],
    ['primary', 'secondary', 'special'],
    ['primary', 'special', 'secondary'],
  ] as const) {
    const s = launch([...keys]);
    const cue = fired(s, 1);
    assert.equal(s.time, plain.time);
    assert.equal(s.vx, plain.vx + 7);
    assert.equal(s.vy, plain.vy - 3.5);
    assert.equal(cue.at, s.time);
    assert.equal(s.quality, plain.quality);
    assert.equal(s.flaps, plain.flaps);
    assert.equal(s.taps, plain.taps);
    for (const kind of ['jump', 'bounce'])
      assert.equal(s.events.filter((e) => e.kind === kind).length, 1);
  }
});

void test('pressing RUN in the air cannot rescue an early YEET', () => {
  const s = runway();
  act(s, 'special');
  stepGame(s);
  assert.equal(s.phase, 'approach');
  assert.equal(s.launchSpan, undefined);
  const mash = structuredClone(s);
  act(mash, 'primary');
  until(mash, 'landing');
  assert.equal(mash.jumpMiss, 'early');
  assert.equal(mash.savedHop, undefined);
  until(s, 'landing');
  assert.deepEqual(mash, s);
  assert.equal(s.failed, true);
  assert.equal(specialPad(s), undefined);
  assert.equal(s.special?.use, 0);
  assert.equal(
    s.events.some((e) => e.sound === voice(1)),
    false,
  );
});

void test('even the last compression tick has Buck, Bite and a separately directed spring in every world', async () => {
  for (const { id } of WORLDS) {
    await bookSpecial(id);
    const s = runway(id);
    gallopToStar(s);
    act(s, 'secondary');
    until(s, 'compression');
    while (s.phaseTime + STEP < TRACK.compressionTime) stepGame(s);
    for (const key of ['primary', 'secondary'] as const) {
      const plain = structuredClone(s),
        extra = structuredClone(s);
      act(extra, 'special');
      for (const pose of [plain, extra]) {
        act(pose, key);
        stepGame(pose);
        assert.equal(pose.phase, 'flight');
      }
      const n = home(id, 'spring');
      const cue = fired(extra, n);
      assert.equal(cue.side, key);
      assert.equal(cue.dx, key === 'primary' ? 14 : 0);
      assert.equal(cue.dy, key === 'secondary' ? -7 : 0);
      assert.equal(extra.vx, plain.vx + cue.dx);
      assert.equal(extra.vy, plain.vy + cue.dy);
      assert.deepEqual(extra.vault, plain.vault);
      assert.deepEqual(extra.crew, plain.crew);
      assert.equal(performanceAt(extra)?.row.cue.move, n);
    }
  }
});

void test('countdown, pause, hit stop and the four historical versions cannot consume an extra press', () => {
  for (const version of [7, 8, 9, 10]) {
    const base = runway('farm', version);
    act(base, 'special');
    stepGame(base);
    assert.equal(base.special, undefined);
    assert.equal(specialPad(base), undefined);
    assert.equal(base.phase, 'runup');
  }
  const s = runway();
  s.phase = 'countdown';
  act(s, 'special');
  assert.equal(s.special, undefined);
  s.phase = 'runup';
  s.paused = true;
  act(s, 'special');
  assert.equal(s.special, undefined);
  s.paused = false;
  act(s, 'primary');
  act(s, 'special');
  s.hitStop = STEP;
  stepGame(s);
  assert.ok(specialPending(s));
  assert.equal(s.phase, 'runup');
  s.paused = true;
  const frozen = structuredClone(s);
  stepGame(s);
  assert.deepEqual(s, frozen);
  s.paused = false;
  stepGame(s);
  assert.equal(s.phase, 'approach');
});

function flying(world: WorldId = 'farm') {
  const s = runway(world);
  Object.assign(s, {
    phase: 'flight',
    launched: true,
    firstRun: false,
    x: 9000,
    y: -1200,
    vx: 470,
    vy: -160,
    crew: boardingOrder(world, 754),
    routine: newRoutine(),
  });
  openSky(s);
  return s;
}

void test('STUNT alone plays every flight routine, even on adjacent ticks without a single flap or roll', async () => {
  for (const { id } of WORLDS) {
    await bookSpecial(id);
    const s = flying(id);
    const flaps = s.flaps;
    const order = [home(id, 'air'), 55, 56, 57];
    for (let i = 0; i < 12; i++) {
      const n = order[i % 4];
      if (!n) assert.fail(id);
      assert.equal(scene(s).move, n);
      act(s, 'special');
      stepGame(s);
      assert.equal(s.special?.cue?.move, n);
      assert.equal(s.special?.use, i + 1);
      assert.equal(s.special?.pending, undefined);
      assert.equal(s.events.at(-1)?.sound, voice(n));
      const sample = performanceAt(s);
      assert.equal(sample?.row.cue.move, n);
      if (i)
        assert.ok(
          sample && sample.ms > 80,
          'the new pose must be on stage already',
        );
    }
    assert.equal(s.flaps, flaps);
    assert.equal(s.flipActive, false);
  }
});

void test('the live outside moves steer the next STUNT without hiding any of the other routines', () => {
  for (const [sides, move] of [
    ['L', 55],
    ['R', 56],
    ['LR', 57],
    ['RL', 57],
  ] as const) {
    const s = flying();
    act(s, 'special');
    stepGame(s);
    const first = fired(s, 2);
    for (const side of sides) {
      act(s, side === 'L' ? 'primary' : 'secondary');
      stepGame(s);
    }
    assert.equal(scene(s).move, move);
    const played = new Set<number>();
    for (let i = 0; i < 3; i++) {
      const next = scene(s).move;
      act(s, 'special');
      stepGame(s);
      const cue = fired(s, next);
      assert.notEqual(first.seed, cue.seed);
      played.add(cue.move);
    }
    assert.deepEqual(played, new Set([55, 56, 57]));
    assert.equal(scene(s).move, 2);
  }
});

void test('pressing STUNT every physics tick redirects one impulse and cannot cancel gravity', () => {
  for (const { id } of WORLDS) {
    const s = flying(id);
    s.y = -200;
    s.vy = 0;
    const baseline = structuredClone(s);
    for (let i = 0; i < 120; i++) {
      act(s, 'special');
      stepGame(s);
      stepGame(baseline);
      assert.ok(Math.abs(s.vy - baseline.vy) <= PHYSICS.flapLift / 4 + 1e-6);
      assert.ok(Math.abs(s.vx - baseline.vx) < 14.1);
    }
    assert.equal(s.special?.use, 120);
    assert.ok(s.vy > 0);
  }
});

void test('a normal flight action on either side of the STUNT press has the same cost and cues for every local performance', () => {
  for (const { id } of WORLDS) {
    for (const direction of ['primary', 'secondary'] as const) {
      const a = flying(id),
        b = structuredClone(a),
        c = structuredClone(a);
      act(a, 'special');
      for (const s of [a, b, c]) act(s, direction);
      act(b, 'special');
      stepGame(a);
      stepGame(b);
      stepGame(c);
      const cue = fired(a, home(id, 'air'));
      assert.deepEqual(a, b);
      assert.equal(cue.side, direction);
      assert.equal(cue.dx, direction === 'primary' ? 0 : 14);
      assert.equal(cue.dy, direction === 'primary' ? -PHYSICS.flapLift / 4 : 0);
      for (const key of [
        'flaps',
        'flapCooldown',
        'flipActive',
        'style',
        'crew',
        'routine',
        'airAct',
      ] as const)
        assert.deepEqual(a[key], c[key], key);
    }
  }
});
