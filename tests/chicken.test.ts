import test from 'node:test';
import assert from 'node:assert/strict';
import { Rehearsal } from '../lib/game/crew/chicken';
import { sceneRate } from '../lib/game/data/motion-clock';
import { jumpTarget, STEP } from '../lib/game/simulation';

void test('a keyboard gallop and brisk taps give the practice chicken exactly the same run and jump', () => {
  const key = new Rehearsal(
    { primaryKey: 'ArrowLeft', secondaryKey: 'KeyK' },
    false,
  );
  const click = new Rehearsal(
    { primaryKey: 'ArrowLeft', secondaryKey: 'Space' },
    false,
  );
  key.press('primary', 'KeyK');
  click.press('primary');
  for (let i = 1; i < 500; i++) {
    // Advance one physics tick in the current live presentation rate.
    const elapsed = STEP / sceneRate(key.state);
    key.advance(elapsed);
    click.advance(elapsed);
    if (i % 18 === 0) click.press('primary');
    assert.equal(key.state.x, click.state.x);
    assert.equal(key.state.taps, click.state.taps);
    const jump = jumpTarget(key.state);
    assert.equal(key.pose().hot, jump.ready);
    if (key.state.x >= jump.center) break;
  }
  assert.equal(key.pose().hot, true);
  for (const player of [key, click]) {
    player.press('secondary');
    assert.equal(player.state.phase, 'approach');
    for (let i = 0; i < 96; i++) player.advance(STEP / sceneRate(player.state));
    assert.equal(player.pose().result, 'perfect');
    assert.equal(player.state.phase, 'compression');
    for (let i = 0; i < 210; i++)
      player.advance(STEP / sceneRate(player.state));
    assert.equal(player.active, false);
    assert.equal(player.state.flaps, player.state.maxFlaps);
    assert.equal(player.state.events.length, 0);
  }
});

void test('rehearsal never spends a real try. A first jump flies from anywhere and a missed bird gets up when asked.', () => {
  const bird = new Rehearsal(
    { primaryKey: 'ArrowLeft', secondaryKey: 'Space' },
    false,
  );
  bird.press('secondary');
  assert.equal(bird.active, false);
  assert.equal(bird.pose().result, 'run-first');
  bird.press('primary');
  bird.press('secondary');
  for (let i = 0; i < 140; i++) bird.advance(1 / 60);
  assert.equal(bird.active, false);
  assert.equal(bird.pose().result, 'perfect');
  assert.equal(bird.pose().gold, null);
  bird.press('primary');
  assert.equal(bird.state.taps, 1);
  for (let i = 0; i < 100; i++) bird.advance(1 / 12);
  assert.equal(bird.active, false);
  assert.equal(bird.pose().result, 'late');
  bird.press('primary');
  assert.equal(bird.pose().result, 'running');
});

void test('practice is playable at 15 through 144 Hz with the same assisted touch rules', () => {
  for (const hz of [15, 24, 30, 60, 120, 144])
    for (const assist of [false, true]) {
      const c = new Rehearsal(
        { primaryKey: 'ArrowLeft', secondaryKey: 'KeyR' },
        assist,
      );
      c.press('primary', 'pad-3-primary');
      let green = Infinity;
      for (let i = 1; i < hz * 9 && c.active; i++) {
        c.advance(1 / hz);
        if (c.pose().hot) green = Math.min(i, green);
        if (i - green >= hz * 0.2 && c.state.phase === 'runup')
          c.press('secondary');
      }
      assert.equal(c.state.launched, true, hz + ' Hz, assist ' + assist);
      assert.equal(c.state.taps > 1, assist);
      assert.equal(c.active, false);
    }
});

void test('a second try starts the instant the landing grade appears, even before the bird has settled', () => {
  const bird = new Rehearsal(
    { primaryKey: 'ArrowLeft', secondaryKey: 'Space' },
    false,
  );
  bird.press('primary', 'Space');
  for (let i = 0; i < 500 && !bird.pose().hot; i++) bird.advance(STEP);
  bird.press('secondary');
  for (let i = 0; i < 160 && bird.state.phase === 'approach'; i++)
    bird.advance(STEP);
  assert.equal(bird.state.phase, 'compression');
  assert.match(bird.pose().result, /^(safe|perfect)$/);
  bird.press('primary');
  assert.equal(bird.pose().result, 'running');
  assert.equal(bird.state.taps, 1);
  bird.press('secondary');
  for (let i = 0; i < 140; i++) bird.advance(1 / 60);
  assert.equal(bird.pose().result, 'perfect');
});

void test('old shared trials retain their earlier jump physics', () => {
  const bird = new Rehearsal(
    { primaryKey: 'ArrowLeft', secondaryKey: 'Space' },
    false,
    9,
  );
  bird.press('primary');
  bird.press('secondary');
  for (let i = 0; i < 90; i++) bird.advance(1 / 60);
  assert.equal(bird.pose().result, 'early');
});
