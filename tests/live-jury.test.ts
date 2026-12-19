import { Texture } from 'pixi.js';
import { Tribunal } from '../lib/game/crew/tribunal';
import { withMediumPrecision } from './support/medium-precision';
import assert from 'node:assert/strict';
import test from 'node:test';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { initPhysics } from '../lib/game/crash';
import { land } from '../lib/game/game-state';
import { juryReaction } from '../lib/game/effects/motion/jury-motion';
import { routineJudges, routineScore } from '../lib/game/routine';
import {
  act,
  applyCrashFrame,
  createGame,
  stepGame,
} from '../lib/game/simulation';
import { until } from './support/encore';
import { drop } from './support/landing';
import { plate, results, words } from './support/scorecard';

function airborne(version = 10) {
  const s = createGame();
  Object.assign(s, {
    seed: 348,
    crew: boardingOrder('farm', 348),
    world: 'farm',
    reactive: true,
    contentVersion: version,
    launched: true,
    phase: 'flight',
    time: 6,
    vx: 340,
    vy: -40,
    x: 9500,
    y: -320,
    flaps: 1,
  });
  return s;
}

void test('the spin and filth geese care about different buttons, even if the last turn ends face first', () => {
  const s = airborne();
  act(s, 'primary');
  const one = s.routine!;
  const first = routineJudges(one);
  assert.equal(first[0], 0);
  assert.ok(first[1] > 0);
  assert.equal(first[2], 0);
  for (let i = 0; i < 35; i++) stepGame(s);
  assert.equal(s.routine, one);
  act(s, 'primary');
  assert.ok(routineJudges(s.routine!)[1] > first[1]);
  act(s, 'secondary');
  for (let i = 0; i < 200 && !s.flips; i++) stepGame(s);
  const flown = s.routine!;
  const marks = routineJudges(flown);
  assert.ok(marks[0] > 0);
  assert.equal(marks[2], 0);
  assert.equal(flown.jury?.paid, 0);
  const messy = { ...s };
  const seated = { ...s };
  act(messy, 'secondary');
  land(messy);
  land(seated);
  assert.ok(!messy.routine?.cleanFinish);
  assert.ok(seated.routine?.cleanFinish);
  assert.deepEqual(routineJudges(messy.routine!), marks);
  assert.deepEqual(routineJudges(seated.routine!), marks);
  assert.equal(messy.style, routineScore(messy.routine!));
  assert.deepEqual(routineJudges(one), first);
  assert.equal(one.jury?.wings, 1);
});

void test('a successful launch with no rolls gets all three judges and a tip, even on the left button alone', () => {
  const round = plate(0, true, 10);
  const s = airborne();
  act(s, 'primary');
  land(s);
  Object.assign(round.game, {
    routine: s.routine,
    contentVersion: 10,
    launched: true,
    phase: 'results',
  });
  const visible = words(results(round));
  assert.match(visible, /Spin/i);
  assert.match(visible, /Filth/i);
  assert.match(visible, /Wreck/i);
  assert.match(visible, /breakdown|judges|verdict/i);
  assert.doesNotMatch(visible, /CALL|gold|clean|early|late/);
  const missed = airborne();
  missed.launched = false;
  land(missed, true);
  assert.equal(missed.routine?.jury, undefined);
});

void test('lift punches, farts and alternating floor presses earn style exactly once, through the last shoe', async (t) => {
  await initPhysics();
  const { state: s, wreck: w } = drop({ version: 10, catches: 0 });
  t.after(() => w.dispose());
  land(s);
  const press = (at: number, action?: 'primary' | 'secondary') => {
    until(w, at);
    s.time = s.phaseTime = w.elapsed;
    if (action) w.action(action);
    applyCrashFrame(s, w.snapshot());
    assert.equal(s.style, routineScore(s.routine!));
    return s.routine!;
  };
  const base = press(0);
  const bounce = press(0.1, 'primary');
  assert.ok(routineJudges(bounce)[2] > 0);
  assert.equal(routineJudges(bounce)[1], 0);
  assert.equal(press(0.2), bounce);
  const punch = press(0.26, 'primary');
  assert.ok(routineJudges(punch)[2] > routineJudges(bounce)[2]);
  const launch = press(0.48, 'secondary');
  assert.ok(routineJudges(launch)[2] > routineJudges(punch)[2]);
  const fart = press(0.59, 'secondary');
  assert.ok(routineJudges(fart)[1] > 0);
  assert.equal(fart.jury?.farts, 1);
  assert.equal(fart.jury?.punches, 1);
  assert.equal(fart.jury?.switches, 1);
  assert.equal(fart.jury?.paid, 0);
  const bite = press(2.42);
  const hungry = juryReaction(bite, 2.42).judge;
  for (let i = 0; i < 20; i++) {
    const shot = press(2.43 + i * 0.06, 'secondary');
    assert.equal(juryReaction(shot, s.time).judge, hungry);
  }
  for (let i = 0; i < 100; i++)
    press(4 + i * 0.1, i % 2 ? 'primary' : 'secondary');
  for (let i = 0; i < 240 && s.phase === 'landing'; i++) press(14 + i / 15);
  assert.equal(s.phase, 'results');
  const final = s.routine!;
  assert.equal(final.jury?.wings, 0);
  const earned = routineJudges(final).reduce(
    (sum, mark) => sum + Math.round(mark * 50),
    0,
  );
  assert.ok(earned > 0 && earned <= 1500);
  assert.equal(s.style, earned);
  assert.equal(final.jury?.paid, earned);
  applyCrashFrame(s, w.snapshot());
  assert.equal(s.style, earned);
  assert.deepEqual(routineJudges(base), [0, 0, 0]);
  assert.equal(fart.jury?.farts, 1);
});

void test('old runs still get their original grades and a late launch never buys marks', () => {
  for (const v of [7, 8, 9]) {
    const s = airborne(v);
    act(s, 'secondary');
    for (let i = 0; i < 200 && !s.flips; i++) stepGame(s);
    land(s);
    assert.equal(s.routine?.jury, undefined);
    assert.equal(routineJudges(s.routine!)[0], 3.1);
  }
  const s = airborne();
  s.paused = true;
  act(s, 'primary');
  s.paused = false;
  act(s, 'primary', true);
  land(s);
  assert.deepEqual(routineJudges(s.routine!), [0, 0, 0]);
  assert.ok(s.routine?.jury);
});

void test('the three toilet freeloaders demand fresh pants instead of flashing bogus grades', () => {
  const s = airborne();
  s.phaseTime = 1;
  s.crew = {
    ...boardingOrder('farm', 12),
    rally: { since: 0, queen: 1, hits: [] },
  };
  const show = withMediumPrecision(
    () => new Tribunal({ briefs: Texture.WHITE, knickers: Texture.WHITE }),
  );
  const shot = {
    w: 320,
    h: 501,
    top: 76,
    bottom: 416,
    x: 148,
    y: 251,
    zoom: 0.8,
  };
  function signs(version: number) {
    s.contentVersion = version;
    show.draw(shot, s, false, 1);
    return show.view
      .getChildrenByLabel('wanted-pants', true)
      .filter((p) => p.visible);
  }
  assert.equal(signs(9).length, 0);
  assert.equal(signs(10).length, 3);
  assert.equal(signs(9).length, 0);
  assert.equal(s.style, 0);
});
