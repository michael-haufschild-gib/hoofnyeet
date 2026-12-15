import test from 'node:test';
import assert from 'node:assert/strict';
import { boardingOrder, GATE, passGate } from '../lib/game/catalogue/crew';
import { createGame, jumpTarget, PHYSICS } from '../lib/game/simulation';
import { crashLineup, stompCharge } from '../lib/game/catalogue/crash-show';
import { controlPair } from '../app/arcade/pads';
import type { CrashFrame } from '../lib/game/crash/frame';

function picture(): CrashFrame {
  return {
    time: 2.4,
    abilityReady: true,
    abilityAge: 12.4,
    kicks: 2,
    havoc: 0,
    bossHits: 0,
    bodies: [],
    focusX: 0,
    focusY: 0,
    caption: '',
    flash: 0,
    synergy: '',
    show: crashLineup(
      passGate(boardingOrder('candy', 33), GATE.first, true, 0.5),
    ),
  };
}

void test('right pad opens only with the real green jump cue and assist follows this run', () => {
  const s = createGame();
  s.phase = 'runup';
  s.speed = PHYSICS.maxSpeed;
  s.x = jumpTarget(s).start - 0.1;
  const running = controlPair(s, true);
  assert.equal(running.secondary.label, 'JUMP');
  assert.ok(!running.secondary.hot);
  assert.match(running.primary.detail, /hold/i);
  s.x += 1;
  const opening = controlPair(s, false);
  assert.equal(opening.secondary.hot, true);
  assert.match(opening.primary.detail, /tap/i);
  s.paused = true;
  const paused = controlPair(s, true);
  assert.equal(paused.primary.disabled, true);
  assert.equal(paused.secondary.disabled, true);
});

void test('empty wings become a horn and the roll pad shows real gate timing and recovery', () => {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    y: -172,
    crew: boardingOrder('farm', 443),
    phaseTime: GATE.first - 0.4,
    flaps: 0,
  });
  const air = controlPair(s, false);
  assert.equal(air.primary.label, 'HONK');
  assert.equal(air.primary.disabled, false);
  assert.equal(air.secondary.label, 'ROLL');
  assert.equal(air.secondary.hot, true);
  assert.equal(air.secondary.friend, 'eggatha');
  s.flipActive = true;
  s.flipProgress = 0.4;
  const rolling = controlPair(s, false);
  assert.equal(rolling.secondary.fill, 0.4);
  assert.equal(rolling.secondary.hot, false);
  assert.equal(rolling.primary.hot, false);
  s.phaseTime += 0.34;
  assert.equal(controlPair(s, false).primary.hot, true);
});

void test('crash controls teach kicks, reservations, bounces and who can be called next', () => {
  const s = createGame();
  s.phase = 'landing';
  const w = picture();
  s.wreck = w;
  const begin = controlPair(s, false);
  assert.match(begin.secondary.label, /SPRING/);
  assert.equal(begin.primary.label, 'KICK');
  w.carnage = {
    cues: [],
    attachments: [],
    grab: {
      bodyId: 1,
      propId: 2,
      at: 2,
      until: 2.85,
      queued: ['primary', 'secondary'],
    },
  };
  const held = controlPair(s, false);
  assert.match(held.primary.detail, /queued/i);
  assert.match(held.secondary.detail, /queued/i);
  w.carnage = undefined;
  w.abilityReady = false;
  w.kicks = 0;
  w.abilityAge = 0.15;
  const soon = controlPair(s, false);
  assert.equal(soon.primary.label, 'BOUNCE');
  assert.equal(soon.primary.hot, true);
  assert.equal(soon.secondary.friend, 'porkchop');
  assert.ok((soon.secondary.fill ?? 1) < 1);
  w.abilityAge = 1;
  assert.equal(controlPair(s, false).secondary.hot, true);
  w.time += 0.5;
  assert.equal(controlPair(s, false).primary.hot, false);
  w.time = 20;
  assert.equal(controlPair(s, false).primary.disabled, true);
});

void test('touch can salvage a missed launch with the same short-lived kicks and ability as keyboard', () => {
  const s = createGame();
  s.phase = 'landing';
  s.failed = true;
  s.wreck = { ...picture(), show: undefined };
  const missed = controlPair(s, false);
  assert.equal(missed.primary.disabled, false);
  assert.equal(missed.secondary.disabled, false);
  s.wreck.kicks = 0;
  s.wreck.abilityReady = false;
  const spent = controlPair(s, false);
  assert.equal(spent.primary.disabled, true);
  assert.equal(spent.secondary.disabled, true);
});

void test('a last-second green roll does not promise an unreachable catch under the floor', () => {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    crew: boardingOrder('office', 77),
    phaseTime: GATE.first - 0.32,
    flaps: 0,
    vy: 185,
    y: -15,
  });
  const air = controlPair(s, false);
  assert.equal(air.secondary.hot, false);
  assert.equal(air.secondary.friend, undefined);
  assert.equal(air.secondary.disabled, false);
  assert.match(air.secondary.detail, /wipeout/i);
  s.y = -105;
  const possible = controlPair(s, false);
  assert.equal(possible.secondary.hot, true);
  assert.equal(possible.secondary.friend, 'honcho');
});

void test('contact on the exact gate tick still counts, while touchdown one tick earlier never promises a catch', () => {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    crew: boardingOrder('farm', 99),
    phaseTime: GATE.first - 2 / 120,
    y: -1.2,
    vy: 100,
    flaps: 0,
  });
  assert.equal(controlPair(s, false).secondary.hot, true);
  s.y = -0.8;
  assert.equal(controlPair(s, false).secondary.hot, false);
});

void test('the big finish takes over only after the last bounce, ability, kick and delivery', () => {
  const s = createGame();
  s.phase = 'landing';
  const w = picture();
  Object.assign(w, { kicks: 0, time: 13.4 });
  s.wreck = w;
  const left = () => controlPair(s, false).primary;
  assert.equal(left().disabled, true);
  w.abilityReady = false;
  assert.equal(left().disabled, true);
  w.show = crashLineup(boardingOrder('farm', 1));
  assert.equal(left().label, 'STOMP');
  assert.equal(left().disabled, false);
  assert.equal(left().hot, true);
  w.abilityPending = true;
  assert.equal(left().disabled, true);
  w.abilityPending = false;
  w.time = 12.87;
  assert.equal(left().label, 'BOUNCE');
  w.time = 16;
  w.show = {
    ...w.show,
    stomp: { at: 15.95, x: 0, y: 0, bodyId: 0, charge: stompCharge(w) },
  };
  assert.equal(left().disabled, true);
  w.show = crashLineup(boardingOrder('farm', 1));
  w.settled = true;
  assert.equal(left().disabled, true);
  w.settled = false;
  w.kicks = 1;
  assert.equal(left().label, 'KICK');
});

void test('the stomp meter quotes the live offer and calls out the high point', () => {
  const s = createGame();
  s.phase = 'landing';
  const w = picture();
  w.show = crashLineup(boardingOrder('farm', 7));
  Object.assign(w, {
    kicks: 0,
    time: 13.8,
    abilityReady: false,
    focusY: -351,
    velocityX: 789,
    velocityY: -178,
  });
  s.wreck = w;
  const left = () => controlPair(s, false).primary;
  assert.equal(left().hot, false);
  assert.ok(left().detail.includes('+' + stompCharge(w).points));
  assert.ok(left().fill && left().fill === stompCharge(w).timing);
  w.velocityY = -93;
  assert.equal(left().hot, false);
  assert.match(left().detail, /soon/i);
  assert.ok(left().detail.includes('+' + stompCharge(w).points));
  w.velocityY = -27;
  assert.equal(left().hot, true);
  assert.match(left().detail, /now!/i);
  assert.ok(left().detail.includes('+' + stompCharge(w).points));
});

void test('the horn anticipates a duet without advertising a roll that ends before the catch', () => {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    y: -172,
    crew: boardingOrder('farm', 7),
    phaseTime: GATE.first - 0.34,
    flaps: 0,
    flipActive: true,
    flipProgress: 0.3,
  });
  const horn = () => controlPair(s, false).primary;
  assert.equal(horn().hot, false);
  assert.match(horn().detail, /soon/i);
  s.phaseTime += 0.1;
  assert.equal(horn().hot, true);
  assert.match(horn().detail, /duet/i);
  s.flipProgress = 0.95;
  assert.equal(horn().hot, false);
  assert.doesNotMatch(horn().detail, /duet|soon/i);
  s.flipProgress = 0.43;
  s.flapCooldown = 0.08;
  assert.equal(horn().disabled, true);
  assert.equal(horn().hot, false);
});

void test('a landing spiral is legible through an incoming guest while it can still finish', () => {
  const game = createGame();
  Object.assign(game, {
    phase: 'flight',
    crew: boardingOrder('candy', 387),
    phaseTime: GATE.first - 0.42,
    vy: 162,
    y: -228,
    flaps: 0,
  });
  const pad = () => controlPair(game, false).secondary;
  assert.equal(pad().label, 'SPIRAL');
  assert.equal(pad().friend, 'porkchop');
  assert.equal(pad().hot, true);
  game.flapPose = 0.4;
  assert.equal(pad().label, 'ROLL');
  game.flapPose = 0;
  game.y = -52;
  assert.equal(pad().label, 'ROLL');
  game.y = -229;
  game.flipActive = true;
  assert.equal(pad().label, 'ROLL');
  game.flipActive = false;
  game.phaseTime = 0;
  assert.equal(pad().label, 'SPIRAL');
  assert.match(pad().detail, /low/i);
});

void test('two honks must not ask for a bite before a real rebound is possible', () => {
  const game = createGame();
  game.phase = 'landing';
  const w = picture();
  game.wreck = w;
  const show = w.show;
  if (!show) assert.fail('No stage');
  show.duet = {
    first: { at: 10.4, hit: true },
    second: { at: 11.8, hit: true },
  };
  w.time = 11.83;
  const left = () => controlPair(game, false).primary;
  assert.equal(left().label, 'KICK');
  w.kicks = 0;
  assert.equal(left().hot, false);
  assert.equal(left().detail, 'Teeth on green');
  w.time = 12.9;
  assert.equal(left().hot, true);
  assert.equal(left().detail, 'For teeth!');
  show.lastTap = { at: 12.57, x: 0, y: 0, index: 6, grade: 'good' };
  assert.equal(left().label, 'STOMP');
});

void test('stolen eye has two wind-up instructions and a release cue only while attached', () => {
  const s = createGame();
  s.phase = 'landing';
  const w = picture();
  s.wreck = w;
  w.kicks = 3;
  w.time = 0.05;
  w.eye = { bodyId: 7, leadId: 4, winds: 0 };
  const pad = (gentle = false) => controlPair(s, false, gentle).primary;
  assert.equal(pad().label, 'KICK');
  assert.equal(pad().detail, 'Wind eye 1/3');
  assert.equal(pad(true).detail, 'Wind ball 1/3');
  w.eye.winds = 1;
  w.kickAge = 0.05;
  w.kicks--;
  assert.equal(pad().detail, 'Wind eye 2/3');
  assert.equal(pad().disabled, true);
  w.eye.winds = 2;
  w.kickAge = 0.42;
  w.kicks--;
  assert.equal(pad().detail, 'Fling eye!');
  assert.equal(pad(true).detail, 'Fling ball!');
  assert.equal(pad().hot, true);
  w.eye.snapped = 0;
  assert.equal(pad().detail, '1 left');
  assert.equal(pad().hot, false);
});
void test('a failed v8 leap is a settled slapstick score, never an invitation to kick or call', () => {
  const state = createGame();
  state.phase = 'landing';
  state.failed = true;
  state.jumpMiss = 'post';
  state.wreck = {
    ...picture(),
    jumpMiss: 'post',
    show: undefined,
    abilityReady: false,
    kicks: 0,
  };
  const { primary, secondary } = controlPair(state, false);
  assert.deepEqual([primary.disabled, secondary.disabled], [true, true]);
  assert.deepEqual([primary.label, secondary.label], ['Post', 'Pony']);
  assert.deepEqual([primary.detail, secondary.detail], ['1', '0']);
});
