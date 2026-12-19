import assert from 'node:assert/strict';
import test from 'node:test';
import {
  act,
  createGame,
  PHYSICS,
  STEP,
  stepGame,
} from '../lib/game/simulation';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
import { pickupTime } from '../lib/game/crew/flight';

function roll(before: number, version = 8, mash = false) {
  const game = createGame();
  Object.assign(game, {
    reactive: true,
    contentVersion: version,
    phase: 'flight',
    launched: true,
    y: -1600,
    vx: 100,
    crew: boardingOrder('farm', 32),
  });
  while (game.phaseTime < GATE.first - before - STEP / 2) stepGame(game);
  act(game, 'secondary');
  const target = pickupTime(game);
  const log = game.crew;
  while (game.phaseTime < GATE.first + GATE.grace + STEP) {
    if (mash) act(game, 'secondary');
    stepGame(game);
  }
  return { game, log, target };
}

void test('committing on the incoming guest before green costs the seat even under rapid presses', () => {
  const early = roll(GATE.roll + 0.1, 8, true);
  assert.equal(early.target, Infinity);
  assert.ok(early.game.flips > 0, 'the early stunt still completes');
  assert.equal(early.game.crew?.gate, 1);
  assert.equal(early.game.crew?.team.length, 0);
  assert.equal(early.log?.gate, 0, 'a recorded flight frame is immutable');
  assert.equal(early.game.crew?.last?.points, 0);
  const saved = roll(GATE.roll + 0.1, 7, true);
  assert.ok(Number.isFinite(saved.target));
  assert.equal(
    saved.game.crew?.team.length,
    1,
    'pre-v8 replays and saved runs keep their roll rules',
  );
});
void test('a centred roll pushes the horse farther and faster, and leaves the grace catch intact', () => {
  const gold = roll(PHYSICS.flipTime / 2).game;
  const green = roll(0.14).game;
  const late = roll(-0.16).game;
  assert.equal(late.crew?.team.length, 1);
  assert.equal(green.crew?.team.length, 1);
  assert.equal(green.crew?.last?.perfect, false);
  assert.equal(gold.crew?.last?.perfect, true);
  assert.ok(gold.vx > green.vx + 50);
  assert.ok(gold.x > green.x + 8);
  assert.equal(green.vy, gold.vy);
});

void test('a v10 roll reserves the next real rider from takeoff through the last grace tick', () => {
  for (const lead of [GATE.first, 1.12, 0.94, 0.7, 0.42, 0.12, 0, -0.19]) {
    const { game, log } = roll(lead, 10);
    assert.equal(game.crew?.gate, 1);
    assert.equal(
      game.crew?.team.length,
      1,
      'lost seat with ' + lead + ' seconds left',
    );
    assert.ok(game.crew?.last?.points);
    assert.equal(game.crew?.last?.friend, 'eggatha');
    assert.equal(log?.team.length, 0);
  }
  assert.equal(roll(0.94, 9, true).game.crew?.team.length, 0);
  assert.equal(roll(0.94, 10, true).game.crew?.team.length, 1);
});

void test('booking outlasts a fast spin, respects touchdown and buys only one seat', () => {
  const game = createGame();
  Object.assign(game, {
    phase: 'flight',
    launched: true,
    reactive: true,
    y: -310,
    vx: 200,
    vy: -400,
    crew: boardingOrder('farm', 9),
  });
  game.mod.flip = 0.75;
  act(game, 'secondary');
  while (game.phaseTime < 1) stepGame(game);
  assert.equal(game.flipActive, false);
  assert.equal(game.crew?.team.length, 0);
  const low = structuredClone(game);
  low.y = -0.25;
  low.vy = 150;
  stepGame(low);
  assert.equal(low.phase, 'landing');
  assert.equal(low.crew?.team.length, 0);
  while (game.phaseTime < 3.2) stepGame(game);
  assert.equal(game.crew?.gate, 2);
  assert.equal(game.crew?.team.length, 1);
  assert.equal(game.crew?.team[0]?.perfect, false);
  assert.equal(game.crew?.last?.points, 0);
});
