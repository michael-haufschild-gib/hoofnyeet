import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plate, results, landing, words } from './support/scorecard';
import { createGame, stepGame, TRACK } from '../lib/game/simulation';
import {
  beginTrick,
  completeTrick,
  finishRoutine,
  newRoutine,
} from '../lib/game/routine';

void test('the result teaches the direction of the real trampoline miss', () => {
  for (const [x, phase, label, hint] of [
    [414, 'approach', /TOO EARLY/, /Wait for green/],
    [1245, 'approach', /TOO LATE/, /Jump sooner/],
    [1031, 'runup', /NO JUMP/, /Jump before/],
  ] as const) {
    const round = plate(0);
    round.run.mode = 'quick';
    const s = (round.game = createGame());
    s.reactive = true;
    s.contentVersion = 8;
    s.phase = phase;
    s.x = x;
    s.y = 0;
    s.vy = 10;
    stepGame(s);
    assert.equal(
      s.failed,
      true,
      `miss at ${x} should register, bed at ${TRACK.trampoline}`,
    );
    s.phase = 'results';
    const card = results(round);
    assert.match(card, label);
    assert.match(card, hint);
  }
});

void test('new contracts track the actual skill and give the missing lesson when even an excellent distance falls short', () => {
  const second = plate(1, false, 8);
  assert.match(words(landing(second)), /Bounce once/);
  assert.match(words(results(second)), /Bounce once/);
  second.show.bounces++;
  assert.match(landing(second), /skill-progress is-clear/);
  const finale = plate(8, true, 8);
  finale.show.bounces = 2;
  finale.show.perfect = 1;
  finale.show.calls = 1;
  assert.match(words(landing(finale)), /1\/2 bounces/i);
  assert.match(words(results(finale)), /1 more bounce/i);
  assert.doesNotMatch(words(results(finale)), /CALL|KICK/);
  finale.show.perfect++;
  assert.match(landing(finale), /skill-progress is-clear/);
});

void test('gold, committed boost and lost fuel are visible even with the judges present', () => {
  const race = plate(0, true, 8);
  race.run.mode = 'quick';
  race.run.status = 'won';
  race.show.bounces = 3;
  race.show.perfect = 2;
  race.show.bank = {
    state: 'bust',
    pot: 2000,
    paid: 1250,
    turn: 4,
    last: { grade: 'early', delta: -0.44, at: 4.66, points: 0 },
  };
  const roll = beginTrick(newRoutine(), { ...race.game, beans: false });
  race.game.routine = finishRoutine(
    completeTrick(roll, { x: 2491, y: -40, time: 0.9, base: 100 }),
    { ...race.game, time: 1.1, interrupted: false },
  );
  const text = words(results(race));
  assert.match(text, /3 bounces · 2 gold/);
  assert.match(text, /\+1,250 BOOST/);
  assert.match(text, /0.16 s early/);
  assert.match(text, /Lost 2,000/);
  assert.match(text, /Technique/);
  assert.doesNotMatch(text, /STOMP|CALL/);
});

void test('the rescue ring never turns five hits into six on the scorecard', () => {
  const race = plate(0, false, 8);
  race.show.bounces = 5;
  race.show.perfect = 5;
  race.show.bank = { state: 'banked', turn: 6, paid: 15000, pot: 0 };
  const text = words(results(race));
  assert.match(text, /5 bounces · 5 gold/);
  assert.match(text, /\+15,000 BOOST/);
  assert.doesNotMatch(text, /Six rings/);
});

void test('recovering on the final ring still reports earlier spilled fuel', () => {
  const race = plate(0, true, 8);
  race.run.mode = 'quick';
  race.run.status = 'won';
  race.show.bounces = 9;
  race.show.perfect = 7;
  race.show.bank = {
    state: 'banked',
    turn: 10,
    encore: true,
    pot: 0,
    paid: 18900,
    lost: 4650,
    last: { grade: 'perfect', at: 12.9, delta: 0, points: 1500 },
  };
  const text = words(results(race));
  assert.match(text, /Lost 4,650 on misses/);
  assert.match(text, /\+18,900 BOOST/);
  assert.doesNotMatch(text, /Too late|early/);
});
