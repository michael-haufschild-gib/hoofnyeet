import assert from 'node:assert/strict';
import test from 'node:test';
import type { Screen } from '../lib/game/controller';
import type { Control, Phase } from '../lib/game/simulation';
import { bindingIssue, isBindingCode } from '../lib/game/session/bindings';
import * as input from '../lib/game/session/session-input';

function session(screen: Screen = 'game', phase: Phase = 'runup') {
  const actions: Control[] = [];
  const held = new Set<string>();
  const state = { paused: false, phase };
  return {
    screen,
    state,
    held,
    actions,
    save: { primaryKey: 'Space', secondaryKey: 'ArrowUp' },
    action(action: Control) {
      actions.push(action);
    },
    pause() {
      state.paused = !state.paused;
      held.clear();
    },
    pointerDown(key: string, action: Control) {
      if (held.has(key)) return;
      held.add(key);
      actions.push(action);
    },
    releaseControl(key: string) {
      held.delete(key);
    },
  };
}

class KeyTarget extends EventTarget {
  closest() {
    return null;
  }
}

function press(
  c: ReturnType<typeof session>,
  code: string,
  overrides: Partial<Parameters<typeof input.handleKeyDown>[1]> = {},
) {
  const event = {
    code,
    target: new KeyTarget(),
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    defaultPrevented: false,
    repeat: false,
    ...overrides,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  input.handleKeyDown(c, event);
  return event.defaultPrevented;
}

void test('either action can own KeyP while Escape remains available for pausing', () => {
  for (const binding of ['primaryKey', 'secondaryKey'] as const) {
    const c = session();
    c.save[binding] = 'KeyP';
    assert.equal(press(c, 'KeyP'), true);
    assert.deepEqual(c.actions, [
      binding === 'primaryKey' ? 'secondary' : 'primary',
    ]);
    assert.equal(c.state.paused, false);
    assert.equal(press(c, 'Escape'), true);
    assert.equal(c.state.paused, true);
    assert.equal(c.held.size, 0);
    press(c, 'Escape', { repeat: true });
    assert.equal(c.state.paused, true);
    press(c, 'Escape');
    assert.equal(c.state.paused, false);
  }
  const standard = session();
  press(standard, 'KeyP');
  assert.equal(standard.state.paused, true);
  assert.equal(standard.actions.length, 0);
});

void test('browser shortcuts, IME composition and previously handled keys leave the game alone', () => {
  for (const modifiers of [
    { altKey: true },
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { isComposing: true },
    { defaultPrevented: true },
  ]) {
    const c = session();
    for (const code of ['Space', 'ArrowUp', 'KeyP', 'Escape'])
      assert.equal(press(c, code, modifiers), 'defaultPrevented' in modifiers);
    assert.equal(c.state.paused, false);
    assert.equal(c.held.size, 0);
    assert.deepEqual(c.actions, []);
  }
});

void test('holding a key only sends a new action after a real release', () => {
  const c = session('game', 'flight');
  press(c, 'Space', { repeat: true });
  assert.equal(c.held.size, 0);
  press(c, 'Space');
  press(c, 'Space');
  press(c, 'Space', { repeat: true });
  press(c, 'ArrowUp');
  assert.deepEqual(c.actions, ['primary', 'secondary']);
  assert.deepEqual([...c.held], ['Space', 'ArrowUp']);
  c.held.delete('Space');
  press(c, 'Space');
  assert.deepEqual(c.actions, ['primary', 'secondary', 'primary']);
});

void test('a fresh Run hold accepts the start card and crosses the loading screen, nothing else does', () => {
  let accepted = 0;
  const c = {
    ...session('briefing', 'title'),
    preparation: { failed: false, guide: 'reading' },
    dismissTutorial() {
      accepted++;
      c.preparation.guide = 'queued';
    },
  };
  c.save.secondaryKey = 'KeyP';
  assert.equal(press(c, 'Space'), false);
  assert.equal(press(c, 'KeyP', { repeat: true }), true);
  assert.equal(accepted, 0);
  assert.equal(c.held.size, 0);
  assert.equal(press(c, 'KeyP'), true);
  assert.equal(accepted, 1);
  assert.deepEqual([...c.held], ['KeyP']);
  c.held.clear();
  assert.equal(press(c, 'KeyP'), true);
  assert.equal(accepted, 1);
  c.held.clear();
  c.preparation.failed = true;
  assert.equal(press(c, 'KeyP'), false);
  assert.equal(c.held.size, 0);
  assert.deepEqual(c.actions, []);
  assert.equal(c.state.paused, false);
});

void test('only the home start shortcut and active gameplay claim action keys', () => {
  const home = session('home', 'title');
  assert.equal(press(home, 'ArrowUp'), false);
  assert.equal(press(home, 'Space'), true);
  assert.deepEqual(home.actions, ['primary']);
  for (const screen of ['results', 'briefing', 'pitstop'] as const) {
    const menu = session(screen);
    for (const code of ['Space', 'ArrowUp', 'KeyP', 'Escape'])
      assert.equal(press(menu, code), false);
    assert.equal(menu.held.size, 0);
    assert.deepEqual(menu.actions, []);
  }
  const paused = session();
  paused.state.paused = true;
  for (const c of [paused, session('game', 'replay')]) {
    assert.equal(press(c, 'Space'), false);
    assert.equal(c.held.size, 0);
    assert.equal(c.actions.length, 0);
  }
});

void test('remapping accepts physical letter and arrow codes without losing the other action', () => {
  const { save } = session();
  for (const code of [
    'KeyA',
    'KeyP',
    'KeyZ',
    'Digit1',
    'Numpad9',
    'Space',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
  ]) {
    assert.equal(isBindingCode(code), true);
    assert.equal(bindingIssue(save, 'primaryKey', code), null);
  }
  assert.equal(bindingIssue(save, 'primaryKey', 'ArrowUp'), 'duplicate');
  assert.equal(bindingIssue(save, 'secondaryKey', 'Space'), 'duplicate');
  for (const invalid of [
    '',
    'Key1',
    'Keyp',
    'Escape',
    'Tab',
    'Arrow',
    'KeyA ',
    'ShiftLeft',
    'Digit10',
    'NumpadEnter',
    true,
    null,
    {},
  ]) {
    assert.equal(isBindingCode(invalid), false);
    assert.equal(bindingIssue(save, 'primaryKey', invalid), 'unsupported');
  }
});

void test('touch and pen divide the actual canvas while mouse buttons work anywhere', () => {
  const canvas = { getBoundingClientRect: () => ({ left: 70, width: 320 }) };
  for (const pointerType of ['touch', 'pen']) {
    assert.equal(
      input.fieldAction({ pointerType, button: 0, clientX: 229 }, canvas),
      'primary',
    );
    assert.equal(
      input.fieldAction({ pointerType, button: 0, clientX: 230 }, canvas),
      'secondary',
    );
    assert.equal(
      input.fieldAction({ pointerType, button: 0, clientX: 305 }, canvas),
      'secondary',
    );
  }
  for (const clientX of [90, 350]) {
    assert.equal(
      input.fieldAction({ pointerType: 'mouse', button: 0, clientX }, canvas),
      'primary',
    );
    assert.equal(
      input.fieldAction({ pointerType: 'mouse', button: 2, clientX }, canvas),
      'secondary',
    );
    assert.equal(
      input.fieldAction({ pointerType: 'mouse', button: 1, clientX }, canvas),
      'special',
    );
  }
});

void test('releasing a field pointer twice leaves the other finger, pad and keyboard pressed', () => {
  const c = session();
  for (const key of [
    'field-4-primary',
    'field-40-secondary',
    'pad-9-primary',
    'Space',
  ])
    c.held.add(key);
  input.releaseFieldPointer(c, 4);
  input.releaseFieldPointer(c, 4);
  assert.deepEqual(
    [...c.held],
    ['field-40-secondary', 'pad-9-primary', 'Space'],
  );
  input.releaseFieldPointer(c, 40);
  assert.deepEqual([...c.held], ['pad-9-primary', 'Space']);
});

void test('holding Run and pressing left sends one jump and releases the two mouse buttons independently', () => {
  for (const surface of ['field', 'pad'] as const) {
    const c = session();
    const primary = `${surface}-1-right-primary`;
    const secondary = `${surface}-1-secondary`;
    const change = (button: number, buttons: number, pointerType = 'mouse') =>
      input.mouseChord(
        c,
        surface,
        {
          button,
          buttons,
          pointerType,
          pointerId: 1,
        },
        c.state.phase === 'runup',
      );
    c.held.add('Space');
    c.held.add('field-2-primary');
    change(0, 3);
    c.pointerDown(primary, 'primary');
    change(0, 3, 'touch');
    change(0, 3, 'pen');
    change(-1, 3);
    assert.deepEqual(c.actions, ['primary']);
    change(0, 3);
    change(-1, 3);
    assert.deepEqual(c.actions, ['primary', 'secondary']);
    c.state.phase = 'approach';
    change(2, 1);
    assert.deepEqual([...c.held], ['Space', 'field-2-primary', secondary]);
    change(2, 3);
    change(0, 2);
    assert.deepEqual(
      [...c.held],
      ['Space', 'field-2-primary', `${surface}-1-right-secondary`],
    );
    assert.deepEqual(c.actions, ['primary', 'secondary', 'secondary']);
    input.releaseFieldPointer(c, 1, surface);
    change(0, 3);
    assert.deepEqual([...c.held], ['Space', 'field-2-primary']);
  }
});

void test('key capture distinguishes Escape from Tab, held repeats and browser shortcuts', () => {
  const { save } = session();
  const key = {
    code: 'KeyP',
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    repeat: false,
    defaultPrevented: false,
  };
  const capture = (change: Partial<typeof key>) =>
    input.remapIntent(save, 'primaryKey', { ...key, ...change });
  assert.equal(capture({}), 'bind');
  assert.equal(capture({ code: 'Escape' }), 'cancel');
  assert.equal(capture({ code: 'Tab' }), 'pass');
  assert.equal(capture({ metaKey: true }), 'pass');
  assert.equal(capture({ isComposing: true }), 'pass');
  assert.equal(capture({ repeat: true }), 'repeat');
  assert.equal(capture({ code: 'ArrowUp' }), 'duplicate');
  assert.equal(capture({ code: 'Enter' }), 'unsupported');
  const resume = (change: Partial<typeof key>) =>
    input.pauseShortcut(save, { ...key, ...change });
  assert.equal(resume({}), true);
  assert.equal(resume({ code: 'Escape', repeat: true }), false);
  assert.equal(resume({ code: 'Escape', altKey: true }), false);
  save.primaryKey = 'KeyP';
  assert.equal(resume({}), false);
  assert.equal(resume({ code: 'Escape' }), true);
  assert.equal(
    input.pauseShortcut(save, { ...key, code: '', key: 'Escape' }),
    true,
  );
});

void test('a browser that lost the pointer between focus and capture cannot wedge a held action', () => {
  function broken(error: Error) {
    return {
      setPointerCapture() {
        throw error;
      },
    };
  }
  const working = {
    setPointerCapture(pointer: number) {
      assert.equal(pointer, 17);
    },
  };
  assert.equal(input.capturePress(working, 17), true);
  const ignored = { ...working, hasPointerCapture: () => false };
  assert.equal(input.capturePress(ignored, 17), false);
  assert.equal(input.capturePress({}, 17), false);
  for (const name of ['NotFoundError', 'InvalidStateError']) {
    const node = broken(new DOMException('Detached during focus', name));
    assert.equal(input.capturePress(node, 17), false);
  }
  const faulty = broken(new TypeError('unexpected'));
  assert.throws(() => input.capturePress(faulty, 17), TypeError);
});
