import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Attempt,
  plate,
  results,
  landing,
  words,
} from './support/scorecard';
import { boardingOrder, GATE, passGate } from '../lib/game/catalogue/crew';
import { stompCharge } from '../lib/game/catalogue/crash-show';
import { createGame } from '../lib/game/simulation';
import {
  beginTrick,
  completeTrick,
  finishRoutine,
  newRoutine,
} from '../lib/game/routine';

function tip(attempt: Attempt) {
  const match = results(attempt).match(/class="retry-tip".*?<p>(.*?)<\/p>/);
  if (!match?.[1]) throw new Error('Missing trackside advice');
  return words(match[1]);
}

void test('the visible interview credit and accessible name follow the rider in the cut', () => {
  const race = plate(2);
  race.game.failed = true;
  const live = results(race);
  assert.match(live, /aria-label="Interview Pistachio"/);
  assert.match(words(live), /Pistachio Was that the practice one\?/);
  race.game.outfit = { ponyId: 'midnight', hat: 'space' };
  const archived = results(race);
  assert.match(archived, /aria-label="Interview Midnight Snack"/);
  assert.doesNotMatch(archived, /Pistachio|Buttercup/);
  assert.match(words(archived), /Midnight Snack Was that the practice one\?/);
  assert.match(
    archived,
    /id="interview-answer"[^>]*>Was that the practice one\?/,
  );
});

void test('a charged stomp only earns its winning interview after real contact', () => {
  const race = plate(8);
  race.show.stomp = {
    at: 13.9,
    bodyId: 17,
    x: 400,
    y: -164,
    charge: stompCharge({ focusY: -164 }),
  };
  assert.equal(race.show.stomp.charge.apex, true);
  assert.doesNotMatch(words(results(race)), /Nailed it/);
  race.show.stomp.strike = { at: 14.5, x: 432, y: 0, energy: 1, points: 200 };
  assert.match(words(results(race)), /Nailed it/);
});

void test('a mixed boss miss shows real hits, badge count and every shortfall', () => {
  const race = plate(5, true);
  race.game.distance -= 12;
  race.game.havoc -= 11;
  race.game.bossHits -= 1;
  const card = words(results(race));
  assert.match(card, /4\/5 (boss )?hits/);
  assert.match(card, /1\/2 (crowd )?badges/);
  assert.match(card, /1 more boss hit · 11 more havoc · Reach 320 m/);
  assert.match(card, /Call your crew or bounce on beat/);
  assert.doesNotMatch(card, /Catch a friend/);
  assert.match(tip(race), /CALL.*boss/);
});

void test('a volunteer can call and bounce without satisfying the final airborne catch', () => {
  const race = plate(8);
  Object.assign(race.show, {
    calls: 1,
    bounces: 3,
    perfect: 2,
    volunteers: 2,
    waiting: [{ friend: 'flaps', stampede: false }],
  });
  const card = words(results(race));
  assert.match(card, /2\/3 (crowd )?badges/);
  assert.match(card, /Catch a friend in flight/);
  assert.doesNotMatch(
    card,
    /more boss|more havoc|call your crew|bounce on beat/,
  );
  assert.match(tip(race), /ROLL.*green/);
  assert.doesNotMatch(tip(race), /CALL/);
});

void test('spent calls leave only bounce advice even with a passenger still waiting', () => {
  const race = plate(8, true);
  race.game.world = 'moon';
  race.show.waiting = [{ friend: 'honcho', stampede: false }];
  race.show.calls = 1;
  assert.match(words(results(race)), /Tap BOUNCE after the kicks/);
  assert.doesNotMatch(words(results(race)), /on beat/);
  assert.match(tip(race), /KICK.*BOUNCE.*early/i);
  assert.doesNotMatch(tip(race), /CALL|ROLL/);
  race.show.lastTap = { at: 1.45, x: 300, y: -25, index: 0, grade: 'early' };
  const hud = words(landing(race));
  assert.match(
    hud,
    /3\/3 crowd badges Catch complete Call complete Tap Bounce complete/,
  );
  assert.match(hud, /0 bounces/);
  race.game.bossHits--;
  const card = words(results(race));
  assert.match(card, /1 more boss hit/);
  assert.doesNotMatch(card, /Tap BOUNCE|on beat/);
  delete race.show.tapBadge;
  const archive = words(landing(race));
  assert.match(
    archive,
    /2\/3 crowd badges Catch complete Call complete Bounce/,
  );
  assert.doesNotMatch(archive, /Tap Bounce/);
});

void test('a crew still on standby hears the actual order for a missing call', () => {
  const race = plate(8, true);
  race.show.bounces = 2;
  const text = words(results(race));
  assert.match(text, /Call your crew/);
  assert.match(tip(race), /ability.*CALL/);
  assert.doesNotMatch(tip(race), /ROLL|BOUNCE/);
});

void test('further contacts call for fresh cargo even after all three badges are earned', () => {
  const race = plate(8, true);
  race.game.bossHits = 5;
  race.show.bounces = 2;
  race.show.calls = 1;
  race.show.waiting = [];
  assert.match(words(results(race)), /2 more boss hits/);
  assert.match(tip(race), /CALL/);
  assert.match(tip(race), /once/);
  assert.doesNotMatch(tip(race), /ROLL|BOUNCE/);
});

void test('the boss distance remains visible after impact without rounding a miss up to a win', () => {
  const race = plate(2);
  race.show.bounces = 3;
  race.game.distance -= 0.01;
  const hud = landing(race);
  assert.match(hud, /&lt;240\b/);
  assert.match(words(hud), /240 m target/);
  assert.match(words(hud), /22.0 m after landing/);
  assert.match(words(hud), /3 bounces/);
  assert.match(words(hud), /Bounce complete/);
  assert.match(results(race), /&lt;240\b/);
  assert.match(words(results(race)), /Reach 240 m/);
  assert.match(tip(race), /FLAP/);
  race.game.equipment.push('beans');
  assert.match(tip(race), /FART BOOST/);
});

void test('havoc alone calls for scoring advice and a clean win stands on its own', () => {
  const race = plate(2, true);
  race.game.havoc--;
  assert.match(tip(race), /KICK.*havoc/);
  assert.doesNotMatch(tip(race), /CALL|ROLL|BOOST|100 havoc/);
  race.game.havoc++;
  race.run.status = 'pitstop';
  assert.doesNotMatch(results(race), /result-reason/);
  assert.doesNotMatch(tip(race), /JUMP|ROLL|BOUNCE|CALL/);
});

void test('a missed trampoline outranks suggestions for boss and crew mechanics', () => {
  const race = plate(8);
  race.game.launched = false;
  race.game.failed = true;
  race.game.failureReason = 'A LITTLE EARLY, CAPTAIN.';
  race.game.distance = 0;
  race.game.bossHits = 0;
  const card = words(results(race));
  assert.match(card, /A LITTLE EARLY, CAPTAIN\./);
  assert.match(tip(race), /JUMP.*green/);
  assert.doesNotMatch(card, /more boss|badges|ROLL|CALL/);
  const live = landing(race);
  assert.match(words(live), /Missed jump/);
  assert.doesNotMatch(live, /aria-label="Speed"|Boss objective/);
});

void test('an emptied crew queue still credits the deployed ally beside their badge', () => {
  const race = plate(5, true);
  assert.match(words(landing(race)), /On call 1/);
  race.show.waiting = [];
  race.show.calls = 1;
  const after = words(landing(race));
  assert.match(after, /Called 1/);
  assert.match(after, /2\/2 crowd badges Catch complete Call complete/);
  assert.doesNotMatch(after, /On call 0/);
});

void test('a settled campaign win without a live wreck cannot ask for a retry', () => {
  const race = plate(8);
  race.run.status = 'won';
  race.game = createGame();
  race.game.phase = 'results';
  assert.match(results(race), /TOUR COMPLETE/);
  assert.doesNotMatch(tip(race), /CALL|ROLL|JUMP|BOUNCE|FLAP/);
  assert.doesNotMatch(words(results(race)), /0\/7 boss hits|0\/3 badges/);
});

void test('meeting the badge quota leaves only the actual missed hit in a live boss contract', () => {
  const race = plate(2, true);
  race.game.bossHits--;
  const live = landing(race);
  assert.match(words(live), /2\/3 hits.*240 m target reached/);
  assert.match(
    words(live),
    /1\/1 crowd badges.*Catch complete Call optional Bounce optional/,
  );
  assert.doesNotMatch(live, /boss-progress is-clear/);
  race.game.bossHits++;
  assert.match(landing(race), /boss-progress is-clear/);
});

void test('the judges leave room for a concrete boss hint when they replace the coach', () => {
  const race = plate(2);
  const roll = beginTrick(newRoutine(), { ...race.game, beans: false });
  const trick = completeTrick(roll, { x: 2491, y: -40, time: 0.9, base: 100 });
  race.game.routine = finishRoutine(trick, {
    ...race.game,
    time: 1.1,
    interrupted: false,
  });
  race.game.bossHits = 1;
  const review = results(race);
  assert.match(review, /Judges and routine breakdown/);
  assert.doesNotMatch(review, /retry-tip/);
  assert.match(words(review), /2 more boss hits \(ROLL \+ CALL\)/);
  race.game.crew = passGate(boardingOrder('farm', 31), GATE.first, true, 0.5);
  assert.match(words(results(race)), /2 more boss hits \(try CALL\)/);
});
