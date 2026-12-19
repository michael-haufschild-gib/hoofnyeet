import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEYS } from '../lib/game/session/bindings';
import { promptWord, readyAction } from '../app/arcade/in-field/prompt';
import { createGame, jumpTarget } from '../lib/game/simulation';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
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
    'Click left',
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
