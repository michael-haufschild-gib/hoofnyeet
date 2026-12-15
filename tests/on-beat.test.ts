import assert from 'node:assert/strict';
import test from 'node:test';
import { timing } from '../lib/game/session/action-time';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { createGame, PHYSICS } from '../lib/game/game-state';
import { controlPair } from '../app/arcade/pads';
import { pile } from './support/marker';

function high() {
  const s = createGame();
  s.phase = 'flight';
  s.y = -1800;
  s.crew = boardingOrder('farm', 21);
  return s;
}

void test('roll and duet highlights publish on their first frame including at 15 Hz', () => {
  const s = high();
  const roll =
    GATE.first - Math.min(GATE.roll, PHYSICS.flipTime * s.mod.flip - 0.06);
  s.phaseTime = roll - 0.044;
  const wait = timing(s);
  assert.ok(!controlPair(s, false).secondary.hot);
  s.phaseTime += 1 / 15;
  assert.equal(controlPair(s, false).secondary.hot, true);
  assert.notEqual(timing(s), wait);
  s.flaps = 0;
  s.flipActive = true;
  s.flipProgress = 0.34;
  s.phaseTime = GATE.first - GATE.honk - 0.037;
  const aim = timing(s);
  assert.ok(!controlPair(s, false).primary.hot);
  s.phaseTime += 1 / 15;
  assert.equal(controlPair(s, false).primary.hot, true);
  assert.notEqual(timing(s), aim);
});

void test('the royal fling publishes on the actual sweep, independent of the flight timer', () => {
  const s = high();
  if (!s.crew) assert.fail('Missing passengers');
  s.crew.rally = { since: 1.7, queen: 1, hits: [], primed: 0 };
  s.phaseTime = 2.08;
  s.flipActive = true;
  s.flipProgress = 0.01;
  const idle = timing(s);
  assert.equal(controlPair(s, false).primary.label, 'FLING');
  assert.ok(!controlPair(s, false).primary.hot);
  s.flipProgress = 0.5;
  assert.equal(controlPair(s, false).primary.hot, true);
  assert.notEqual(timing(s), idle);
  s.flipProgress = 0.55;
  const held = timing(s);
  s.flipProgress = 0.6;
  assert.equal(timing(s), held, 'do not flood the HUD');
});

void test('a lead call, following bounce and the last stomp announce their own windows', () => {
  const s = createGame();
  s.phase = 'landing';
  const show = crashLineup(boardingOrder('farm', 73));
  show.waiting = [{ friend: 'porkchop', stampede: false }];
  const w = (s.wreck = {
    ...pile(),
    show,
    time: 1.75,
    kicks: 0,
    abilityAge: 1.7,
    abilityReady: false,
  });
  const aim = timing(s);
  assert.ok(!controlPair(s, false).secondary.hot);
  w.time = 1.8;
  assert.equal(controlPair(s, false).secondary.hot, true);
  assert.notEqual(timing(s), aim);
  const lead = show.waiting[0];
  if (!lead) assert.fail('Missing lead');
  show.waiting = [];
  show.lastCall = { ...lead, at: 1.8, bodyId: 32 };
  w.time = 2.24;
  const open = timing(s);
  assert.ok(!controlPair(s, false).primary.hot);
  w.time = 2.275;
  assert.equal(controlPair(s, false).primary.hot, true);
  assert.notEqual(timing(s), open);
  w.time = 13.28;
  const breath = timing(s);
  w.time = 13.34;
  assert.equal(controlPair(s, false).primary.label, 'STOMP');
  assert.notEqual(timing(s), breath);
});
