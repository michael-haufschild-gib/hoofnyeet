import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEYS, runwayKeys } from '../lib/game/session/bindings';
import { promptWord, readyAction } from '../app/arcade/in-field/prompt';
import {
  act,
  createGame,
  jumpTarget,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
import { airLesson } from '../app/arcade/skill-progress';
import { air } from '../app/arcade/flight-pads';
import { eventObjective } from '../lib/game/catalogue/crowd-goals';
import { initPhysics } from '../lib/game/crash';
import { drop } from './support/landing';
import { until, untilGold } from './support/encore';
import { waitingCourse } from './support/waiting-course';
import { RINGS } from '../lib/game/catalogue/encores/banking';

const keys = { primaryKey: 'Space', secondaryKey: 'ArrowUp' };
void test('one command for the current device, including both default keyboard layouts', () => {
  assert.equal(
    promptWord('primary', DEFAULT_KEYS, 'keyboard', { runway: true }),
    'Press → / D',
  );
  assert.equal(
    promptWord('secondary', DEFAULT_KEYS, 'keyboard', { runway: true }),
    'Press ← / A',
  );
  assert.equal(
    promptWord('primary', DEFAULT_KEYS, 'mouse', { runway: true }),
    'Click right',
  );
  assert.equal(
    promptWord('secondary', DEFAULT_KEYS, 'mouse', { runway: true }),
    'Click left',
  );
  assert.equal(promptWord('primary', DEFAULT_KEYS), 'Press ← / A');
  assert.equal(promptWord('secondary', DEFAULT_KEYS), 'Press → / D');
  assert.equal(promptWord('primary', keys, 'keyboard'), 'Press Space');
  assert.equal(promptWord('secondary', keys, 'keyboard'), 'Press Up');
  assert.equal(
    promptWord('secondary', { ...keys, secondaryKey: 'KeyK' }, 'keyboard'),
    'Press K',
  );
  assert.equal(
    promptWord('primary', { ...keys, primaryKey: 'ArrowRight' }, 'keyboard'),
    'Press Right',
  );
  assert.equal(promptWord('primary', keys, 'mouse'), 'Click left');
  assert.equal(promptWord('secondary', keys, 'mouse'), 'Click right');
  assert.equal(promptWord('secondary', keys, 'touch'), undefined);
  assert.equal(promptWord(undefined, keys, 'keyboard'), undefined);
});

void test('a chosen keyboard pair narrows the default hints without masking custom keys or pointer controls', () => {
  const remapped = { ...DEFAULT_KEYS, secondaryKey: 'KeyF' };
  assert.equal(
    promptWord('primary', remapped, 'keyboard', {
      runway: true,
      pair: 'letters',
    }),
    'Press F',
  );
  assert.equal(
    promptWord('secondary', remapped, 'keyboard', {
      runway: true,
      pair: 'letters',
    }),
    'Press A',
  );
  assert.equal(
    promptWord('secondary', remapped, 'keyboard', {
      runway: true,
      pair: 'arrows',
    }),
    'Press ←',
  );
  assert.equal(
    promptWord('primary', DEFAULT_KEYS, 'keyboard', { pair: 'letters' }),
    'Press A',
  );
  assert.equal(
    promptWord('secondary', DEFAULT_KEYS, 'keyboard', { pair: 'arrows' }),
    'Press →',
  );
  assert.equal(
    promptWord('primary', DEFAULT_KEYS, 'mouse', {
      runway: true,
      pair: 'arrows',
    }),
    'Click right',
  );
  assert.equal(
    promptWord('primary', DEFAULT_KEYS, 'touch', { pair: 'letters' }),
    undefined,
  );
});

async function quickCountdown(t: TestContext) {
  const { game, gate, win } = waitingCourse(t);
  Object.assign(win, { performance });
  t.mock.method(game.renderer, 'event', () => {});
  game.save.controlsSeen = true;
  game.save.guide = false;
  gate.resolve();
  await game.start('farm');
  return game;
}

void test('Run held through a returning Quick countdown chooses prompts before the first stride', async (t) => {
  const game = await quickCountdown(t);
  assert.equal(game.state.phase, 'countdown');
  assert.equal(game.state.firstRun, undefined);
  game.action('secondary', false, 'mouse');
  assert.equal(game.playInput, undefined);
  game.action('primary', false, 'keyboard');
  assert.equal(game.playInput, 'keyboard');
  game.pointerDown('field-2-primary', 'primary', 'mouse');
  assert.equal(game.playInput, 'mouse');
  game.pointerDown('pad-3-primary', 'primary', 'touch');
  assert.equal(game.playInput, 'touch');
  assert.equal(game.state.taps, 0);
});

void test('the jump gesture overrides the gallop gesture until the next attempt', async (t) => {
  const game = await quickCountdown(t);
  const s = game.state;
  s.phase = 'runup';
  game.pointerDown('pad-1-primary', 'primary', 'touch');
  assert.equal(game.playInput, 'touch');
  game.action('secondary');
  assert.equal(game.playInput, 'keyboard');
  s.phase = 'flight';
  game.pointerDown('field-2-secondary', 'secondary', 'mouse');
  assert.equal(game.playInput, 'keyboard');
  game.home();
  await game.start('reef');
  assert.equal(game.playInput, undefined);
  game.state.phase = 'runup';
  game.action('primary');
  game.pointerDown('field-1-secondary', 'secondary', 'mouse');
  assert.equal(game.playInput, 'mouse');
  game.pause(true);
  game.pause(false);
  assert.equal(game.playInput, 'mouse');
});

void test('only the actionable jump and rotation windows get an instruction over the picture', () => {
  const s = createGame();
  assert.equal(readyAction(s), undefined);
  s.phase = 'runup';
  s.speed = 341;
  const j = jumpTarget(s);
  assert.equal(readyAction(s), 'primary');
  s.x = j.start - 3;
  assert.equal(readyAction(s), undefined);
  s.x = j.center;
  assert.equal(readyAction(s), 'secondary');
  s.x = j.end + 2;
  assert.equal(readyAction(s), undefined);
  s.phase = 'flight';
  s.crew = boardingOrder('farm', 333);
  s.launched = true;
  s.reactive = true;
  s.contentVersion = 8;
  s.y = -300;
  s.vy = -80;
  s.phaseTime = GATE.first - 0.39;
  assert.equal(readyAction(s), 'secondary');
  s.flipActive = true;
  s.flaps = 1;
  assert.equal(readyAction(s), 'primary');
  s.flapCooldown = 0.3;
  assert.equal(readyAction(s), undefined);
  s.paused = true;
  s.flipActive = false;
  assert.equal(readyAction(s), undefined);
});

void test('a premature jump prompts the chosen Run key only while a rescue is possible', () => {
  const s = createGame();
  s.phase = 'runup';
  s.reactive = true;
  s.contentVersion = 10;
  act(s, 'secondary');
  assert.equal(readyAction({ ...s, contentVersion: 11 }), undefined);
  const action = readyAction(s);
  const runway = runwayKeys(s);
  assert.equal(
    promptWord(action, DEFAULT_KEYS, 'keyboard', { runway, pair: 'letters' }),
    'Press D',
  );
  assert.equal(
    promptWord(action, DEFAULT_KEYS, 'keyboard', { runway, pair: 'arrows' }),
    'Press →',
  );
  assert.equal(readyAction({ ...s, paused: true }), undefined);
  assert.equal(readyAction({ ...s, contentVersion: 9 }), undefined);
  act(s, 'primary');
  assert.equal(readyAction(s), undefined);
});

void test('an open bubble takes priority, then hands the prompt back to a ready roll', () => {
  const s = createGame();
  s.phase = 'flight';
  s.y = -815;
  s.phaseTime = 0.92;
  s.seed = 2;
  s.flaps = 2;
  s.bill = { opening: 'bubbles', apex: 'rally', finale: 'surgery' };
  s.crew = boardingOrder(s.world, s.seed);
  assert.equal(readyAction(s), 'primary');
  s.crew.bubble = { at: 0.7, won: true };
  assert.equal(readyAction(s), 'secondary');
});

function whaleFlight(seed = 8630) {
  const s = createGame();
  s.contentVersion = 10;
  s.phase = 'flight';
  s.world = 'gut';
  s.reactive = s.launched = true;
  s.seed = seed;
  s.y = -46;
  s.vy = -252;
  s.ability = 'honk';
  s.equipment = ['beans', 'honk'];
  s.bill = { opening: 'bubbles', apex: 'vortex', finale: 'surgery' };
  s.crew = boardingOrder(s.world, seed);
  return s;
}

function grandGoal(stage: number) {
  return eventObjective({
    mode: 'tour',
    campaign: 'grand',
    contentVersion: 10,
    stage,
  });
}

function bothReady(s: GameState) {
  const pads = air(s);
  assert.equal(pads.primary.hot, true);
  assert.equal(pads.secondary.hot, true);
  return pads;
}

void test('a required rider gets the keyboard and mouse hint until the seat is reserved', () => {
  const s = whaleFlight();
  const catchGoal = grandGoal(12);
  const bossGoal = grandGoal(17);
  assert.equal(readyAction(s, catchGoal), 'primary');
  for (let i = 0; i < 6; i++) stepGame(s);
  const pads = bothReady(s);
  assert.equal(pads.primary.label, 'FART BOOST');
  assert.equal(pads.secondary.label, 'EGG ROLL');
  const action = readyAction(s, catchGoal);
  assert.equal(promptWord(action, DEFAULT_KEYS), 'Press → / D');
  assert.equal(promptWord(action, DEFAULT_KEYS, 'mouse'), 'Click right');
  assert.equal(promptWord(action, DEFAULT_KEYS, 'touch'), undefined);
  assert.equal(readyAction(s, bossGoal), 'secondary');
  act(s, 'secondary');
  assert.equal(s.crew?.reserved, 0);
  assert.equal(readyAction(s, catchGoal), 'primary');
  assert.equal(readyAction(s, bossGoal), 'primary');
});

void test('lift saves a short first spin without losing a reachable rider', () => {
  const s = whaleFlight(8461);
  const goal = grandGoal(12);
  if (!s.crew) assert.fail('Expected a rider');
  s.crew.gate = 2;
  s.equipment = ['magnet', 'rubber', 'confetti', 'rocket', 'honk'];
  s.mod.gravity = 1.03;
  s.flaps = 3;
  Object.assign(s, { phaseTime: 3.492, y: -174.238, vy: 145.168 });
  assert.equal(airLesson(s, goal), 'both');
  assert.equal(readyAction(s, goal), 'secondary');
  Object.assign(s, { phaseTime: 3.592, y: -159.108, vy: 156.498 });
  assert.equal(airLesson(s, goal), 'lift');
  assert.equal(readyAction(s, goal), 'primary');
  const dive = structuredClone(s);
  Object.assign(dive, { phaseTime: 3.808, y: -122.44, vy: 181.047 });
  assert.equal(airLesson(dive, goal), 'rider');
  assert.equal(readyAction(dive, goal), 'secondary');
  act(s, 'secondary');
  for (let i = 0; i < 13; i++) stepGame(s);
  assert.equal(airLesson(s, goal), 'lift');
  const noWing = { ...s, flaps: 0 };
  assert.equal(airLesson(noWing, goal), 'wind');
  assert.equal(readyAction(noWing, goal), 'secondary');
  act(s, 'primary');
  assert.equal(airLesson(s, goal), undefined);
  for (let i = 0; i < 150 && s.phase === 'flight'; i++) stepGame(s);
  assert.equal(s.flips, 1);
  assert.equal(s.crew.team.length, 1);
});

void test('optional catches and archived timed pops keep the wing prompt', () => {
  const s = whaleFlight();
  s.phaseTime = 0.92;
  bothReady(s);
  assert.equal(readyAction(s, grandGoal(0)), 'primary');
  assert.equal(readyAction(s, grandGoal(6)), 'primary');
  s.contentVersion = 9;
  bothReady(s);
  assert.equal(readyAction(s, grandGoal(12)), 'primary');
});

void test('a second rider stays optional after the required catch', () => {
  const s = whaleFlight(4);
  act(s, 'secondary');
  for (let i = 0; i < 193; i++) stepGame(s);
  assert.equal(s.crew?.team.length, 1);
  bothReady(s);
  assert.equal(readyAction(s, grandGoal(17)), 'primary');
});

void test('the bank only prompts a ready payout or a charged bounce, then clears before the boot', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({});
  t.after(() => wreck.dispose());
  const prompt = () => {
    state.wreck = wreck.snapshot();
    return readyAction(state);
  };
  until(wreck, 0.55);
  assert.equal(prompt(), 'primary');
  untilGold(wreck, 0);
  assert.equal(prompt(), 'primary');
  wreck.action('primary');
  assert.equal(prompt(), undefined);
  until(wreck, 1.82);
  assert.equal(prompt(), 'secondary');
  until(wreck, 1.99);
  assert.equal(prompt(), undefined);
  until(wreck, 2.47);
  assert.equal(prompt(), 'primary');
  for (let i = 1; i < RINGS.count; i++) {
    untilGold(wreck, i);
    assert.equal(prompt(), 'primary');
    wreck.action('primary');
  }
  assert.equal(prompt(), undefined);
  until(wreck, 14.4);
  assert.equal(prompt(), undefined);
});
