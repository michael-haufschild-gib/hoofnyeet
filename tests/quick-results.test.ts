import {
  airLesson,
  bounceCue,
  missingSkill,
  lessonAdvice,
  runwayGoal,
} from '../app/arcade/skill-progress';
import { lessonTarget } from '../app/arcade/crowd';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plate, results, landing, words } from './support/scorecard';
import { quiet, eggOn } from '../lib/game/catalogue/encores/antics';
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

void test('the runway calls for a real button, independent of the boss hit count', () => {
  const task = (stage: number) => {
    const { game, goal } = plate(stage, false, 10);
    game.reactive = true;
    game.ability = 'honk';
    return runwayGoal(game, goal);
  };
  assert.equal(task(0), '120 m');
  assert.equal(task(1), 'BOUNCE ×1');
  assert.equal(task(3), 'EGG ROLL ×1');
  assert.equal(task(5), 'BOUNCE ×1');
  assert.equal(task(6), 'EGG ROLL + RIDER');
  assert.equal(task(7), 'BOUNCE ×2');
  assert.equal(task(8), 'RIDER + BOUNCE ×2');
});

void test('a rider on a botched trick still needs one finished spin', () => {
  const { game, goal } = plate(6, false, 10);
  game.reactive = true;
  game.ability = 'honk';
  assert.match(goal.skill?.hint ?? '', /full spin/i);
  assert.equal(airLesson(game, goal), 'both');
  assert.match(lessonAdvice(game, goal) ?? '', /EGG ROLL.*spin.*rider/i);
  const rider = plate(6, true, 10).game;
  assert.equal(airLesson(rider, goal), 'spin');
  game.routine = completeTrick(
    beginTrick(newRoutine(), { ...game, beans: false }),
    {
      x: 2491,
      y: -40,
      time: 0.9,
      base: 100,
    },
  );
  game.flips = 1;
  assert.equal(airLesson(game, goal), 'rider');
  game.crew = rider.crew;
  assert.equal(airLesson(game, goal), undefined);
});

void test('a late spin that still caught the rider only asks for the spin again', () => {
  const round = plate(6, true, 10);
  const { game, goal } = round;
  game.reactive = true;
  game.ability = 'honk';
  game.flipActive = true;
  game.flipProgress = 0.86;
  round.show.bank = { state: 'bust', turn: 2, pot: 0, untimed: true };
  assert.equal(missingSkill(game, goal), 'Finish one spin');
  assert.match(lessonAdvice(game, goal) ?? '', /EGG ROLL.*earl.*spin/i);
  assert.match(words(results(round)), /EGG ROLL.*earl.*spin/i);
  assert.match(words(landing(round)), /Missed spin.*EGG ROLL.*early/i);
});

void test('rider advice follows the reachable seat through a low dive and a rescue flap', () => {
  const round = plate(8, false, 10);
  const { game: s, goal } = round;
  round.show.bank = { state: 'bust', turn: 2, pot: 0, untimed: true };
  const crew = s.crew;
  if (!crew) assert.fail('Missing seat');
  const wreck = s.wreck;
  s.wreck = null;
  Object.assign(s, {
    phase: 'flight',
    reactive: true,
    ability: 'dynamite',
    phaseTime: 4.492,
    y: -136,
    vy: 210,
  });
  crew.gate = 2;
  assert.equal(
    airLesson(s, goal),
    'rider',
    'last legal catch is still advertised',
  );
  crew.gate++;
  Object.assign(s, { phaseTime: 4.608, y: -114 });
  assert.equal(
    airLesson(s, goal),
    undefined,
    'the next passenger arrives below ground',
  );
  s.vy = -530;
  assert.equal(
    airLesson(s, goal),
    'rider',
    'a spare wing can buy enough air even before a bubble appears',
  );
  s.vy = 210;
  crew.reserved = crew.gate;
  s.phase = 'results';
  s.wreck = wreck;
  assert.match(lessonAdvice(s, goal) ?? '', /BLAST.*early.*rider/i);
  assert.match(words(results(round)), /BLAST.*early.*rider/i);
  assert.match(words(landing(round)), /Missed catch/i);
  s.contentVersion = 9;
  assert.match(lessonAdvice(s, goal) ?? '', /turns green/i);
});

void test('the lesson goes quiet when earned, paid, or out of reach', () => {
  const { game, goal, show } = plate(8, false, 10);
  assert.equal(airLesson(game, goal), 'rider');
  assert.equal(airLesson(plate(8, true, 10).game, goal), undefined);
  assert.equal(airLesson(game, plate(3, false, 10).goal), 'spin');
  const w = game.wreck;
  if (!w) assert.fail('Expected wreck');
  show.bank = { state: 'live', pot: 0, turn: 0, untimed: true };
  w.time = 3;
  assert.match(bounceCue(game, goal) ?? '', /BOUNCE ×2/);
  w.bossHit = { at: 2.9, hits: 3, id: 1 };
  assert.equal(bounceCue(game, goal), undefined);
  w.time = 6;
  show.perfect = show.bounces = 1;
  assert.match(bounceCue(game, goal) ?? '', /BOUNCE ×1/);
  show.perfect = show.bounces = 2;
  assert.equal(bounceCue(game, goal), undefined);
  show.perfect = show.bounces = 0;
  show.bank.state = 'bust';
  assert.equal(bounceCue(game, goal), undefined);
});

void test('a short rolling wreck offers the first bounce before friction can end the run', () => {
  const { game, goal, show } = plate(1, false, 11);
  const w = game.wreck;
  if (!w) assert.fail('Expected wreck');
  show.rolling = true;
  show.bank = { state: 'live', turn: 0, pot: 0, untimed: true };
  show.bounces = 0;
  w.time = 0.42;
  assert.equal(bounceCue(game, goal), undefined);
  w.time = 1;
  assert.match(bounceCue(game, goal) ?? '', /BOUNCE ×1/);
  show.bounces = 1;
  assert.equal(bounceCue(game, goal), undefined);
  show.bounces = 0;
  w.settled = true;
  assert.equal(bounceCue(game, goal), undefined);
});

void test('another left tap while the next bounce charges is a punch', () => {
  const round = plate(7, true, 10);
  const { show, game, goal } = round;
  show.bank = { state: 'bust', turn: 1, pot: 0, untimed: true };
  show.perfect = show.bounces = 1;
  show.antics = eggOn(quiet, 'primary', 0.29, true);
  assert.doesNotMatch(lessonAdvice(game, goal) ?? '', /PUNCH/);
  show.antics = eggOn(show.antics, 'primary', 0.8, false);
  assert.match(words(results(round)), /PUNCH.*back .*BOUNCE/);
  show.perfect = show.bounces = 2;
  assert.equal(lessonAdvice(game, goal), undefined);
});

void test('a rival preview separates boss hits from required actions', () => {
  const lead = (stage: number) => lessonTarget(plate(stage, true, 10).goal);
  assert.equal(lead(1), 'Bounce once');
  assert.equal(lead(2), '1 hit · BOUNCE once');
  assert.equal(lead(5), '2 hits · BOUNCE fires a rider');
  assert.equal(lead(7), '2 bounces');
  assert.equal(lead(8), '3 hits · Catch a rider, BOUNCE twice');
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

void test('the current scorecard gives the missed goal and real move names even when the judges take over', () => {
  for (const judged of [false, true]) {
    const round = plate(8, false, 10);
    const { game, show } = round;
    game.reactive = true;
    game.ability = 'dynamite';
    game.quality = 0.1;
    game.takeoffError = -37;
    show.bank = { state: 'banked', turn: 1, pot: 0, untimed: true, paid: 450 };
    if (judged) {
      const trick = beginTrick(newRoutine(), { ...game, beans: false });
      game.routine = finishRoutine(
        completeTrick(trick, { x: 2491, y: -40, time: 0.9, base: 100 }),
        { ...game, time: 1.1, interrupted: true },
      );
      game.flips = 1;
    }
    const catchUp = words(results(round));
    assert.match(catchUp, /BLAST.*rider/);
    assert.doesNotMatch(catchUp, /\d+ ms|earlier|later|gold star|on green/);
    game.crew = plate(8, true, 10).game.crew;
    assert.match(words(results(round)), /BOUNCE/);
    show.bounces = show.perfect = 2;
    show.calls = 2;
    game.bossHits = 0;
    assert.match(words(results(round)), /BOUNCE.*boss/);
    game.bossHits = round.goal.bossHits;
    game.distance = 7;
    assert.match(words(results(round)), /DETONATE.*distance/);
  }
});

void test('a missed flight action is labelled as a retry on the ground', () => {
  const round = plate(3, false, 10);
  round.game.reactive = true;
  round.game.ability = 'frog';
  round.show.bank = { state: 'bust', turn: 0, pot: 0, untimed: true };
  const pause = words(landing(round));
  assert.match(pause, /Missed spin.*LICK in flight/);
  assert.doesNotMatch(pause, /LICK to spin/);
  assert.match(words(results(round)), /LICK.*spin/);
  const rider = plate(6, false, 10);
  rider.game.reactive = true;
  rider.game.ability = 'honk';
  assert.match(words(landing(rider)), /Missed catch.*EGG ROLL in flight/);
  const boss = plate(2, true, 10);
  boss.show.bounces = boss.show.perfect = 1;
  assert.match(words(landing(boss)), /1\/1 hit\b/);
});

void test('Tours show what this event added to the total without paying for a failed try', () => {
  const round = plate(7, true, 10);
  const { game, run } = round;
  Object.assign(game, { distance: 1719.9, style: 2178, havoc: 10800 });
  run.score = 234313;
  const card = () => words(results(round));
  for (const status of ['pitstop', 'won'] as const) {
    run.status = status;
    assert.match(card(), /\+30,177 234,313 total/);
  }
  run.status = 'briefing';
  assert.match(card(), /\+0 234,313 total/);
  run.status = 'lost';
  assert.match(card(), /\+0 234,313 total/);
  run.mode = 'quick';
  assert.match(card(), /30,177 points/);
  assert.doesNotMatch(card(), /234,313/);
});
