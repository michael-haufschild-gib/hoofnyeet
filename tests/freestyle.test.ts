import { padClock } from '../app/arcade/in-field/pad-clock';
import assert from 'node:assert/strict';
import test from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
import {
  act,
  createGame,
  PHYSICS,
  startGame,
  STEP,
  stepGame,
} from '../lib/game/simulation';
import { newRoutine } from '../lib/game/routine';

function show(version = 10) {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    contentVersion: version,
    reactive: true,
    launched: true,
    x: 10900,
    y: -300,
    vy: -80,
    vx: 370,
    crew: boardingOrder('farm', 443),
    routine: newRoutine(),
  });
  return s;
}
function tick(s: ReturnType<typeof show>, seconds: number) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepGame(s);
}

void test('every wing press has an answer without buying a second flap or honk', () => {
  const s = show();
  s.flaps = 1;
  act(s, 'primary');
  const paid = s.airAct;
  const lift = s.vy;
  const cooldown = s.flapCooldown;
  assert.equal(paid?.wing, 'flap');
  const pads = controlPair(s, false);
  assert.equal(pads.primary.label, 'SPIT');
  assert.equal(pads.primary.disabled, false);
  assert.equal(pads.primary.fill, undefined);
  for (let i = 0; i < 20; i++) act(s, 'primary');
  assert.equal(s.vy, lift);
  assert.equal(s.flapCooldown, cooldown);
  assert.equal(s.style, 0);
  assert.equal(paid?.wing, 'flap');
  assert.equal(s.airAct?.wing, 'spit');
  assert.equal(s.events.filter((e) => e.sound === 'motorboat').length, 1);
  assert.equal(s.events.filter((e) => e.kind === 'flap').length, 1);
  assert.equal(s.airAct?.wings, 2);
  tick(s, 0.48);
  assert.equal(controlPair(s, false).primary.label, 'HONK');
  act(s, 'primary');
  const honked = s.crew?.honkAt;
  assert.equal(s.airAct?.wing, 'honk');
  tick(s, 0.12);
  act(s, 'primary');
  assert.equal(s.airAct?.wing, 'spit');
  assert.equal(s.crew?.honkAt, honked);
  assert.equal(s.events.filter((e) => e.sound === 'honk').length, 1);
});

void test('wind an active move to launch one follow-on and keep its seat even at 15Hz', () => {
  const s = show();
  act(s, 'secondary');
  const first = s.airAct;
  const pads = controlPair(s, false);
  assert.equal(pads.secondary.disabled, false);
  assert.match(pads.secondary.detail, /again|wind|double/i);
  tick(s, 1 / 15);
  for (let i = 0; i < 30; i++) act(s, 'secondary');
  assert.equal(first?.turn, 'roll');
  assert.equal(s.airAct?.turn, 'wind');
  assert.equal(s.airAct?.turns, 2);
  assert.equal(s.flips, 0);
  assert.equal(s.routine?.completed, 0);
  tick(s, PHYSICS.flipTime * 0.85);
  assert.equal(s.flips, 1);
  assert.equal(s.flipActive, true);
  assert.ok(s.flipProgress > 0);
  tick(s, PHYSICS.flipTime + 0.1);
  assert.equal(s.flips, 2);
  assert.equal(s.routine?.completed, 2);
  assert.equal(s.flipActive, false);
  assert.ok(s.crew?.team.length);
});

void test('punch a turn across a crossing to secure the approaching guest immediately', () => {
  const s = show();
  s.phaseTime = GATE.first - 0.03;
  act(s, 'secondary');
  tick(s, 0.04);
  assert.equal(s.crew?.gate, 1);
  assert.equal(s.flipActive, true);
  act(s, 'secondary');
  assert.equal(s.crew?.reserved, 1);
});

void test('same-frame two thumbs both count, key repeat and pause do not, next attempt is fresh', () => {
  const s = show();
  act(s, 'secondary');
  act(s, 'primary');
  const heard = s.airAct;
  assert.equal(heard?.switches, 1);
  assert.equal(heard?.wings, 1);
  assert.equal(heard?.turns, 1);
  act(s, 'secondary', true);
  s.paused = true;
  act(s, 'primary');
  assert.equal(s.airAct, heard);
  startGame(s);
  assert.equal(s.airAct, undefined);
});

void test('earlier invitations keep their original rotations and recovery', () => {
  const s = show(9);
  act(s, 'primary');
  act(s, 'primary');
  act(s, 'secondary');
  act(s, 'secondary');
  const pads = controlPair(s, false);
  assert.equal(pads.primary.disabled, true);
  assert.equal(pads.secondary.disabled, true);
  assert.equal(s.airAct, undefined);
  tick(s, 1.8);
  assert.equal(s.flips, 1);
  assert.equal(s.flaps, 2);
});

void test('all visible passengers grant the star with any committed trick even when a fast turn ends early', () => {
  for (const early of [1.18, 0.95, 0.4, 0.08, -0.08]) {
    const s = show();
    s.mod.flip = 0.75;
    s.phaseTime = GATE.first - early;
    act(s, 'secondary');
    tick(s, Math.max(0.1, early + 0.01));
    assert.equal(s.crew?.last?.perfect, true, 'lead ' + early);
  }
});

void test('only guided v10 hides the timing rail and omits aiming directions', () => {
  const game = createGame();
  Object.assign(game, {
    contentVersion: 10,
    reactive: true,
    phase: 'runup',
    speed: 275,
  });
  for (const x of [90, 215, 854, 1001]) {
    game.x = x;
    const pads = controlPair(game, true);
    assert.equal(padClock(game), undefined);
    assert.equal(pads.secondary.fill, undefined);
    assert.doesNotMatch(pads.secondary.detail, /gold|aim|needle/i);
    if (x === 90) assert.match(pads.secondary.detail, /speed|power|range/i);
  }
  for (const version of [9, 11]) {
    game.contentVersion = version;
    assert.ok(padClock(game));
    assert.equal(controlPair(game, true).secondary.hot, true);
  }
});

void test('every visible rider offers a v10 trick from the start with no moving eye to stop', () => {
  const game = Object.assign(createGame(), {
    launched: true,
    reactive: true,
    phase: 'flight' as const,
    y: -240,
    vy: -80,
    phaseTime: 0.22,
    crew: boardingOrder('office', 49),
  });
  const { secondary } = controlPair(game, false);
  assert.equal(secondary.hot, true);
  assert.equal(secondary.friend, 'honcho');
  assert.equal(secondary.fill, undefined);
  assert.match(secondary.detail, /catch/i);
  assert.match(secondary.detail, /spin/i);
  assert.equal(
    controlPair({ ...game, contentVersion: 9 }, false).secondary.hot,
    false,
  );
});

void test('Honk Cannon keeps the instrument and the roll distinct even with no wings left', () => {
  const s = show();
  s.ability = 'honk';
  s.flaps = 0;
  for (const age of [0, 0.73, 0.97]) {
    s.phaseTime = age;
    const { primary, secondary } = controlPair(s, false);
    assert.equal(primary.label, 'HONK');
    assert.match(secondary.label, /ROLL/);
    assert.notEqual(primary.label, secondary.label);
  }
});
