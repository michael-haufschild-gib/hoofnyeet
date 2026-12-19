import { Text, Texture } from 'pixi.js';
import { RoutineShow } from '../lib/game/effects/shows/routine-show';
import { Tribunal } from '../lib/game/crew/tribunal';
import { withMediumPrecision } from './support/medium-precision';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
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
  STEP,
} from '../lib/game/simulation';
import { until } from './support/encore';
import { drop, takeoff } from './support/landing';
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

async function floor(t: TestContext) {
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
  return { s, w, press };
}

void test('lift punches, farts and alternating floor presses earn style exactly once, through the last shoe', async (t) => {
  const { s, w, press } = await floor(t);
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
  const squeeze = press(0.61, 'primary');
  assert.equal(squeeze.jury?.punches, 2);
  assert.equal(w.snapshot().show?.antics?.punches, 1);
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

function paddles(t: TestContext) {
  const show = new RoutineShow({ goose: Texture.WHITE });
  t.after(() => {
    show.front.destroy({ children: true });
    show.behind.destroy({ children: true });
  });
  return (s: ReturnType<typeof createGame>, time: number, reduced = false) => {
    show.update(s, time, {
      w: 320,
      h: 353,
      zoom: 1,
      world: { x: 0, y: 0 },
      hudInset: 80,
      captionInset: 33,
      cameraX: s.x,
      gentle: false,
      reduced,
      budget: { density: 1 },
    });
    return show.front.children
      .filter((c) => show.front.visible && c.visible && c.alpha > 0.5)
      .map((c) => {
        const taste = c.getChildByLabel('juror-taste', true);
        const grade = c.getChildByLabel('juror-grade', true);
        if (!(taste instanceof Text && grade instanceof Text))
          assert.fail('Missing live paddle');
        return taste.text + ' ' + grade.text;
      });
  };
}

void test('a flap mid-roll gives Spin the next solo even without another button press', (t) => {
  const show = paddles(t);
  const s = takeoff('farm', 15, 'standard');
  act(s, 'secondary');
  for (let i = 0; i < 40; i++) stepGame(s);
  act(s, 'primary');
  const flap = s.time;
  for (let i = 0; i < 90 && !s.flips; i++) stepGame(s);
  assert.equal(s.flips, 1);
  assert.deepEqual(show(s, s.time), ['FILTH 1.8']);
  assert.deepEqual(show(s, flap + 0.8), ['SPIN 2.9']);
});

void test('a fart then a bounce get two legible solos after the panel, including on rewind', async (t) => {
  const { s, press } = await floor(t);
  const show = paddles(t);
  press(0);
  assert.deepEqual(show(s, 0.5), []);
  assert.deepEqual(show(s, 2), ['SPIN 0.0', 'FILTH 0.0', 'WRECK 0.0']);
  press(6.825, 'secondary');
  const pair = press(7.125, 'primary');
  assert.deepEqual(routineJudges(pair), [0, 1.7, 1.8]);
  s.paused = true;
  act(s, 'secondary');
  assert.deepEqual(show(s, s.time), ['FILTH 1.7']);
  s.paused = false;
  for (const reduced of [false, true]) {
    assert.deepEqual(show(s, 7.5, reduced), ['FILTH 1.7']);
    assert.deepEqual(show(s, 7.6, reduced), ['WRECK 1.8']);
    assert.deepEqual(show(s, 8.25, reduced), ['WRECK 1.8']);
    assert.deepEqual(show(s, 10, reduced), []);
  }
  assert.equal(s.routine, pair);
  assert.equal(pair.jury?.paid, 0);
});

void test('the trio consumes its own pending grades without blocking the first solo after exit', async (t) => {
  const { s, press } = await floor(t);
  const show = paddles(t);
  press(4.55, 'secondary');
  assert.deepEqual(show(s, 4.74), []);
  press(4.8, 'primary');
  assert.deepEqual(show(s, 4.85), ['WRECK 1.8']);
  assert.deepEqual(show(s, 5.7), ['WRECK 1.8']);

  const other = await floor(t);
  other.press(4.1, 'primary');
  other.press(4.18, 'secondary');
  assert.deepEqual(show(other.s, 4.92), []);
  other.press(4.95, 'primary');
  assert.deepEqual(show(other.s, 5), ['WRECK 2.4']);
});

void test('simultaneous grades take turns and alternating taps keep each goose on stage long enough to read', async (t) => {
  const { s, press } = await floor(t);
  const show = paddles(t);
  press(5, 'secondary');
  press(5, 'primary');
  assert.deepEqual(show(s, 5.6), ['FILTH 1.7']);
  assert.deepEqual(show(s, 5.8), ['WRECK 1.8']);
  let last = 'WRECK';
  let since = 5.74;
  let changes = 0;
  for (let i = 0; i < 55; i++) {
    const at = 5.9 + i * 0.1;
    const routine = press(at, i % 2 ? 'primary' : 'secondary');
    const visible = show(s, s.time);
    assert.equal(visible.length, 1);
    const [name, grade] = (visible[0] ?? '').split(' ');
    assert.ok(name === 'WRECK' || name === 'FILTH');
    const marks = routineJudges(routine);
    assert.equal(Number(grade), name === 'WRECK' ? marks[2] : marks[1]);
    if (name === last) continue;
    assert.ok(at - since >= 0.64, 'Unpausable flicker at ' + at);
    last = name;
    since = at;
    changes++;
  }
  assert.ok(changes >= 5, 'One goose hid its neighbour through the mash');
});

void test('free taps count at any pace while the gag and its sound finish once', async (t) => {
  await initPhysics();
  function mash(gap: number, sounds: number) {
    const { state: s, wreck: w } = drop({ version: 10, catches: 0 });
    t.after(() => w.dispose());
    land(s);
    let noises = 0;
    for (let i = 0; i < 24; i++) {
      until(w, i * gap * STEP);
      w.action('secondary');
      w.action('secondary');
      noises += w.drain().filter((e) => e.sound === 'hell-burp').length;
      applyCrashFrame(s, w.snapshot());
    }
    assert.equal(noises, sounds);
    assert.equal(w.snapshot().show?.antics?.farts, sounds);
    assert.equal(s.routine?.jury?.farts, 24);
    assert.equal(s.routine?.jury?.paid, 0);
    return routineJudges(s.routine!);
  }
  assert.deepEqual(mash(58, 12), mash(64, 24));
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
