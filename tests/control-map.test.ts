import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignedAction,
  DEFAULT_KEYS,
  keyLabel,
  rebind,
  savedKeys,
  validBindings,
} from '../lib/game/session/bindings';
import {
  mouseChord,
  pointerKey,
  releaseFieldPointer,
} from '../lib/game/session/session-input';
import { TabSettings } from '../lib/game/session/tab-settings';
import { defaultSave } from '../lib/game/storage';
import type { Control } from '../lib/game/simulation';
import { promptWord } from '../app/arcade/in-field/prompt';
import { pair } from './support/save-tabs';

void test('a cold session restores comfort options and the last complete keyboard layout', (t) => {
  const { first, tab } = pair(t);
  first.setPreference('reduced', true);
  first.setPreference('gentle', true);
  first.setBindings(rebind(first.save, 'specialKey', 'ArrowRight'));
  const { game } = tab();
  assert.equal(game.save.reduced, true);
  assert.equal(game.save.gentle, true);
  assert.equal(game.audio.gentle, true);
  assert.equal(game.save.primaryKey, 'ArrowLeft');
  assert.equal(game.save.secondaryKey, 'ArrowUp');
  assert.equal(game.save.specialKey, 'ArrowRight');
});

void test('a remapped arrow survives a missing partner on either side', () => {
  for (const old of [
    { primaryKey: 'ArrowRight', secondaryKey: 'Key1' },
    { primaryKey: 'Escape', secondaryKey: 'ArrowLeft' },
  ]) {
    assert.deepEqual(savedKeys(old), {
      primaryKey: 'ArrowRight',
      secondaryKey: 'ArrowLeft',
      specialKey: 'ArrowUp',
    });
  }
});

void test('a confirmed key conflict swaps explicit keys or takes only the alternate', () => {
  const swapped = rebind(DEFAULT_KEYS, 'specialKey', 'ArrowLeft');
  assert.equal(swapped.specialKey, 'ArrowLeft');
  assert.equal(swapped.primaryKey, 'ArrowUp');
  assert.equal(assignedAction(swapped, 'ArrowUp', true), 'secondary');
  assert.equal(assignedAction(swapped, 'ArrowLeft', true), 'special');
  assert.equal(assignedAction(swapped, 'KeyA'), undefined);
  const alias = rebind(DEFAULT_KEYS, 'specialKey', 'KeyD');
  assert.equal(alias.secondaryKey, 'ArrowRight');
  assert.equal(assignedAction(alias, 'KeyD', true), 'special');
  assert.equal(assignedAction(alias, 'ArrowRight', true), 'primary');
  assert.equal(keyLabel(alias, 'secondary', { pair: 'letters' }), '→');
  assert.equal(keyLabel(alias, 'special', { pair: 'arrows' }), 'D');
  assert.equal(assignedAction(alias, 'KeyW'), undefined);
  assert.equal(validBindings(alias), true);
  assert.equal(validBindings({ ...alias, primaryKey: 'KeyD' }), false);
  assert.equal(validBindings({ ...alias, specialKey: 'F1' }), false);
});

void test('third-key prompts follow the last keyboard family and respect the mouse and custom keys', () => {
  assert.equal(promptWord('special', DEFAULT_KEYS), 'Press ↑ / W');
  assert.equal(
    promptWord('special', DEFAULT_KEYS, 'keyboard', {
      runway: true,
      pair: 'letters',
    }),
    'Press W',
  );
  assert.equal(
    promptWord('special', DEFAULT_KEYS, 'keyboard', { pair: 'arrows' }),
    'Press ↑',
  );
  assert.equal(promptWord('special', DEFAULT_KEYS, 'mouse'), 'Middle click');
  assert.equal(promptWord('special', DEFAULT_KEYS, 'touch'), undefined);
  const keys = rebind(DEFAULT_KEYS, 'specialKey', 'Numpad7');
  assert.equal(
    promptWord('special', keys, 'keyboard', { pair: 'arrows' }),
    'Press Num 7',
  );
});

void test('transient storage conflicts do not splice a current keyboard with half of a different map', () => {
  const tabs = new TabSettings();
  const here = defaultSave();
  const other = {
    ...here,
    ...rebind(here, 'primaryKey', 'ArrowUp'),
    effects: false,
  };
  tabs.receive(other);
  assert.deepEqual(tabs.forStorage(here), other);
  const edited = tabs.edit(here, 'specialKey', 'Digit6');
  const result = tabs.forStorage(edited);
  assert.equal(result.effects, false);
  assert.equal(result.specialKey, 'Digit6');
  assert.equal(result.primaryKey, 'ArrowLeft');
  assert.equal(result.secondaryKey, 'ArrowRight');
  assert.equal(validBindings(result), true);
  assert.deepEqual(savedKeys({ ...here, specialKey: 'ArrowLeft' }), {
    primaryKey: 'ArrowLeft',
    secondaryKey: 'ArrowRight',
    specialKey: 'ArrowUp',
  });
});

function mouse() {
  const held = new Set<string>();
  const actions: Control[] = [];
  return {
    held,
    actions,
    pointerDown(key: string, action: Control) {
      held.add(key);
      actions.push(action);
    },
    releaseControl(key: string) {
      held.delete(key);
    },
  };
}

void test('all three physical buttons can arrive in either order and release separately', () => {
  for (const surface of ['field', 'pad'] as const)
    for (const first of [1, 2]) {
      const c = mouse();
      const move = (button: number, buttons: number) =>
        mouseChord(
          c,
          surface,
          { pointerType: 'mouse', pointerId: 5, button, buttons },
          true,
        );
      const action = first === 1 ? 'special' : 'primary';
      c.pointerDown(
        pointerKey(surface, { button: first, pointerId: 5 }, action),
        action,
      );
      c.held.add('KeyD');
      c.held.add('field-25-primary');
      move(first === 1 ? 2 : 1, 6);
      move(0, 7);
      move(0, 7);
      move(-1, 7);
      assert.deepEqual(
        c.actions,
        first === 1
          ? ['special', 'primary', 'secondary']
          : ['primary', 'special', 'secondary'],
      );
      move(1, 3);
      assert.equal(c.held.has(surface + '-5-middle-special'), false);
      assert.equal(c.held.has(surface + '-5-right-primary'), true);
      move(0, 2);
      assert.equal(c.held.has(surface + '-5-secondary'), false);
      move(1, 6);
      assert.equal(c.actions.at(-1), 'special');
      releaseFieldPointer(c, 5, surface);
      assert.deepEqual([...c.held], ['KeyD', 'field-25-primary']);
    }
});

void test('a drag with no owner and a middle chord under old rules never start a new action', () => {
  const c = mouse();
  const middle = { button: 1, buttons: 6, pointerId: 3, pointerType: 'mouse' };
  mouseChord(c, 'field', middle, true);
  c.held.add('field-3-right-primary');
  mouseChord(c, 'field', middle, true, false);
  mouseChord(c, 'pad', middle, true);
  assert.deepEqual(c.actions, []);
});
