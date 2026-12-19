import test from 'node:test';
import assert from 'node:assert/strict';
import { Container, Sprite } from 'pixi.js';
import { air } from '../app/arcade/flight-pads';
import { theatre } from './renderer-theatre';
import { act, createGame, stepGame, STEP, TRACK } from '../lib/game/simulation';
import { bubbleCue, soapWindow } from '../lib/game/acts/shampoo';

function start(seed: number, version = 10) {
  const s = createGame();
  s.contentVersion = version;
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

void test('a legacy pop on a green pad trades one wing for false teeth and a second push, without changing an earlier pose', () => {
  const launch = start(2, 9);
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

void test('on old courses an early wing releases the wrong passenger, a late wing stays usable, and 15 Hz hands get a fair window', () => {
  const wrong = start(3, 9);
  const before = wrong.vx;
  act(wrong, 'primary');
  assert.equal(wrong.crew?.bubble?.won, false);
  assert.ok(wrong.vx < before + 40);
  const offers = new Set();
  for (let seed = 2; seed < 40; seed++) {
    const s = start(seed, 9);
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

void test('flap or fart at any point in flight gets one full pop, without a timing instruction', () => {
  for (const seed of [0, 2, 4]) {
    for (const at of [0, 1 / 15, 0.21, 0.88, 1.7, 2.25, 3.4, 6.9]) {
      for (const beans of [true, false]) {
        const s = start(seed);
        if (beans) s.equipment = ['beans'];
        s.phaseTime = at;
        const pad = air(s).primary;
        assert.equal(pad.label, beans ? 'FART BOOST' : 'FLAP');
        assert.doesNotMatch(pad.detail, /green|wait|now/i);
        const before = { ...s };
        act(s, 'primary', true);
        assert.equal(s.crew, before.crew);
        act(s, 'primary');
        assert.deepEqual(s.crew?.bubble, { at, won: true });
        assert.equal(before.crew?.bubble, undefined);
        assert.equal(s.flaps, before.flaps - 1);
        const ordinary = { ...before, bill: undefined, events: [] };
        act(ordinary, 'primary');
        assert.ok(Math.abs(s.vx - ordinary.vx - 94) < 1e-7);
        assert.ok(Math.abs(s.vy - ordinary.vy + 16) < 1e-7);
        s.flapCooldown = 0;
        s.phaseTime += 1;
        act(s, 'primary');
        assert.deepEqual(s.crew?.bubble, { at, won: true });
        assert.equal(
          s.events.filter((e) => e.sound === 'foley-cork').length,
          1,
        );
        assert.equal(
          s.events.some((e) => e.sound === 'foley-flub'),
          false,
        );
      }
    }
  }
});

void test('a stored set of teeth flies out behind Buttercup without bringing the whale or lens back', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const s = start(4);
  await r.load();
  await r.prepareLevel(
    'farm',
    'buttercup',
    undefined,
    'spring',
    undefined,
    s.bill,
  );
  r.w = 390;
  r.h = 844;
  r.pony.position.set(180, 330);
  const stage = r.scene.children.find((p) => p.label === 'bath-night');
  if (!(stage instanceof Container)) assert.fail('No whale');
  const visible = (key: string) =>
    stage.visible &&
    stage.children.find(
      (p) =>
        p instanceof Sprite &&
        p.visible &&
        p.alpha > 0 &&
        p.texture === r.textures[key],
    );
  const draw = (at: number) => {
    s.phaseTime = at;
    r.projection.draw(r, s, at);
  };
  draw(0.31);
  assert.ok(visible('whale'));
  draw(3.6);
  assert.equal(stage.visible, false);
  act(s, 'primary');
  draw(3.77);
  const teeth = visible('dentures');
  if (!(teeth instanceof Sprite)) assert.fail('No teeth after the opening act');
  assert.ok(teeth.x > 0 && teeth.x < r.pony.x);
  assert.ok(teeth.y > 0 && teeth.y < r.pony.y);
  const first = [teeth.x, teeth.y, teeth.rotation, teeth.alpha];
  assert.ok(!visible('whale') && !visible('deflated'));
  assert.ok(!r.scene.filters?.some((f) => f.enabled && f.resources.shampoo));
  draw(5.2);
  assert.equal(stage.visible, false);
  draw(3.77);
  assert.deepEqual([teeth.x, teeth.y, teeth.rotation, teeth.alpha], first);
  s.crew = undefined;
  draw(0.31);
  assert.ok(visible('whale'));
  assert.ok(!visible('dentures'));
});
