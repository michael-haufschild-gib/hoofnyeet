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
