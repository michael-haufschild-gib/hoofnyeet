import test from 'node:test';
import assert from 'node:assert/strict';
import { act, createGame, stepGame, STEP, TRACK } from '../lib/game/simulation';
import { bubbleCue, soapWindow } from '../lib/game/acts/shampoo';

function start(seed: number) {
  const s = createGame();
  s.seed = seed;
  s.reactive = true;
  s.bill = { opening: 'bubbles', apex: 'shoal', finale: 'carriage' };
  s.phase = 'compression';
  s.x = TRACK.trampoline;
  s.speed = 302;
  s.phaseTime = TRACK.compressionTime - STEP;
  s.quality = 0.98;
  stepGame(s);
  return s;
}

void test('pop on a green pad trades one wing for false teeth and a second push, without changing an earlier pose', () => {
  const launch = start(2);
  assert.equal(launch.phase, 'flight');
  const at = soapWindow(launch);
  assert.equal(bubbleCue(launch), 'soon');
  for (let tick = 0; tick < 320 && launch.phaseTime < at + 0.16; tick++)
    stepGame(launch);
  assert.equal(bubbleCue(launch), 'now');
  const old = { ...launch };
  act(launch, 'primary', true);
  assert.equal(launch.crew, old.crew);
  act(launch, 'primary');
  assert.equal(launch.flaps, old.flaps - 1);
  assert.equal(launch.crew?.bubble?.won, true);
  assert.equal(launch.crew?.bubble?.at, old.phaseTime);
  assert.equal(old.crew?.bubble, undefined);
  assert.ok(launch.vx > old.vx + 95);
  assert.equal(bubbleCue(launch), undefined);
  for (let i = 0; i < 80; i++) stepGame(launch);
  act(launch, 'primary');
  assert.equal(launch.events.filter((e) => e.sound === 'foley-cork').length, 1);
  assert.equal(launch.crew?.bubble?.at, old.phaseTime);
});

void test('an early wing releases the wrong passenger, a late wing stays usable, and 15 Hz hands get a fair window', () => {
  const wrong = start(3);
  const before = wrong.vx;
  act(wrong, 'primary');
  assert.equal(wrong.crew?.bubble?.won, false);
  assert.ok(wrong.vx < before + 40);
  const offers = new Set();
  for (let seed = 2; seed < 40; seed++) {
    const s = start(seed);
    offers.add(soapWindow(s));
    let frames = 0;
    for (let frame = 0; frame < 33; frame++) {
      if (bubbleCue(s) === 'now') frames++;
      for (let tick = 0; tick < 8; tick++) stepGame(s);
    }
    assert.ok(frames >= 7);
    assert.equal(bubbleCue(s), undefined);
    act(s, 'primary');
    assert.equal(s.crew?.bubble, undefined);
    assert.equal(s.flaps, 2);
  }
  assert.equal(offers.size, 3);
});
