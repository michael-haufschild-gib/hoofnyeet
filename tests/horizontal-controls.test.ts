import { bindingIssue } from '../lib/game/session/bindings';
import { gallopToStar } from './support/takeoff';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSave, readSave } from '../lib/game/storage';
import { handleKeyDown } from '../lib/game/session/session-input';
import { gallop } from '../lib/game/session/gallop';
import {
  act,
  createGame,
  stepGame,
  type Control,
} from '../lib/game/simulation';

function stored(data: object) {
  return readSave({ getItem: () => JSON.stringify({ version: 2, ...data }) });
}

void test('old defaults migrate independently while intentional remaps survive a reload', () => {
  const fresh = defaultSave();
  assert.equal(fresh.primaryKey, 'ArrowLeft');
  assert.equal(fresh.secondaryKey, 'ArrowRight');
  const prior = stored({
    primaryKey: 'Space',
    secondaryKey: 'ArrowUp',
    best: 500,
  });
  assert.equal(prior.primaryKey, fresh.primaryKey);
  assert.equal(prior.secondaryKey, fresh.secondaryKey);
  assert.equal(prior.best, 500);
  const custom = stored({ primaryKey: 'KeyG', secondaryKey: 'ArrowUp' });
  assert.equal(custom.primaryKey, 'KeyG');
  assert.equal(custom.secondaryKey, 'ArrowRight');
  const reset = stored({
    ...fresh,
    primaryKey: 'Space',
    secondaryKey: 'ArrowUp',
  });
  assert.equal(reset.primaryKey, 'Space');
  assert.equal(reset.secondaryKey, 'ArrowUp');
  const bad = stored({ primaryKey: 'KeyP', secondaryKey: 'KeyP' });
  assert.equal(bad.primaryKey, 'ArrowLeft');
  assert.equal(bad.secondaryKey, 'ArrowRight');
});

function runner(save = defaultSave()) {
  const state = createGame();
  state.phase = 'runup';
  const actions: Control[] = [];
  const game = {
    screen: 'game' as const,
    state,
    held: new Set<string>(),
    save,
    lastGallop: -1,
    run: null,
    action(action: Control) {
      actions.push(action);
      if (action === 'primary') game.lastGallop = state.time;
      act(state, action);
    },
    pause: () => assert.fail('unexpected pause'),
  };
  function press(code: string, repeat = false) {
    let taken = false;
    handleKeyDown(game, {
      code,
      repeat,
      target: null,
      isComposing: false,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      defaultPrevented: false,
      preventDefault: () => {
        taken = true;
      },
    });
    return taken;
  }
  return { game, state, actions, press };
}

void test('both keys gallop, switch hands independently, and jump once per press', () => {
  for (const [run, other, jump] of [
    ['KeyD', 'ArrowRight', 'ArrowLeft'],
    ['ArrowRight', 'KeyD', 'KeyA'],
  ] as const) {
    const { game, state, actions, press } = runner();
    assert.equal(press('Space'), false);
    assert.equal(press('ArrowDown'), false);
    assert.ok(press(run));
    assert.ok(press(run, true));
    assert.ok(press(other));
    assert.equal(state.taps, 2);
    game.held.delete(other);
    for (let i = 0; i < 40; i++) {
      stepGame(state);
      gallop(game);
    }
    assert.equal(state.taps, 4);
    assert.ok(press(jump));
    assert.ok(press(jump, true));
    assert.deepEqual(actions, ['primary', 'primary', 'secondary']);
    assert.equal(state.phase, 'approach');
    // Keeping either hand down through the jump must not fire another act.
    assert.equal(press(run, true), true);
    assert.equal(state.vault, undefined);
    game.held.clear();
    state.launchSpan = 380;
    press('ArrowLeft');
    press('KeyD');
    game.held.clear();
    state.phase = 'flight';
    press('KeyA');
    press('ArrowRight');
    game.held.clear();
    state.phase = 'landing';
    press('ArrowLeft');
    press('KeyD');
    assert.deepEqual(
      actions.slice(3),
      Array(3).fill(['primary', 'secondary']).flat(),
    );
  }
});

void test('a custom key takes priority over a letter and remapping never steals the other hand', () => {
  const standard = defaultSave();
  assert.equal(bindingIssue(standard, 'secondaryKey', 'KeyA'), 'duplicate');
  assert.equal(bindingIssue(standard, 'primaryKey', 'KeyD'), 'duplicate');
  const prior = stored({ primaryKey: 'ArrowLeft', secondaryKey: 'KeyA' });
  const { game, press, actions } = runner(prior);
  game.state.phase = 'flight';
  press('ArrowLeft');
  game.held.delete('ArrowLeft');
  press('KeyA');
  assert.equal(press('KeyD'), false);
  assert.deepEqual(actions, ['primary', 'secondary']);
});

void test('upgraded saves reserve the spare key without taking an intentional Jump or Run', () => {
  const combinations = [
    ['ArrowUp', 'KeyG', 'KeyW'],
    ['KeyG', 'ArrowUp', 'KeyW'],
    ['KeyW', 'ArrowRight', 'ArrowUp'],
    ['ArrowLeft', 'KeyW', 'ArrowUp'],
    ['KeyW', 'ArrowUp', 'Space'],
    ['ArrowUp', 'KeyW', 'Space'],
    ['Space', 'ArrowUp', 'KeyW'],
  ] as const;
  for (const [primaryKey, secondaryKey, specialKey] of combinations) {
    const next = stored({ primaryKey, secondaryKey, bindingRevision: 2 });
    assert.equal(next.bindingRevision, 3);
    assert.equal(next.primaryKey, primaryKey);
    assert.equal(next.secondaryKey, secondaryKey);
    assert.equal(next.specialKey, specialKey);
    assert.equal(stored(next).specialKey, specialKey);
    const { actions, press } = runner(next);
    press(secondaryKey);
    press(primaryKey);
    press(specialKey);
    assert.deepEqual(actions, ['primary', 'secondary', 'special']);
  }
});

void test('up and W are one-shot special controls from v11, never a queued launch or a held flap', () => {
  for (const special of ['ArrowUp', 'KeyW']) {
    const { game, state, actions, press } = runner();
    state.contentVersion = 10;
    assert.equal(press(special), false);
    state.contentVersion = 11;
    state.reactive = true;
    gallopToStar(state);
    press('ArrowRight');
    assert.equal(press(special), true);
    assert.equal(press(special, true), true);
    assert.equal(press(special), true);
    assert.deepEqual(actions, ['primary', 'special']);
    for (let i = 0; i < 260 && !state.launched; i++) stepGame(state);
    assert.equal(state.phase, 'flight');
    assert.equal(state.special?.use, 1);
    press(special, true);
    assert.equal(state.special?.pending, undefined);
    game.held.delete(special);
    press(special);
    assert.equal(state.special?.pending, true);
    stepGame(state);
    assert.equal(state.special?.use, 2);
    assert.equal(state.flaps, state.maxFlaps);
  }
});
