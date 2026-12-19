import test from 'node:test';
import assert from 'node:assert/strict';
import { Container, Sprite, Texture } from 'pixi.js';
import { Airshow } from '../lib/game/effects/viscera/airshow';
import { act, createGame, stepGame } from '../lib/game/simulation';
import { hecklers } from './support/hecklers';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { ponyPose } from '../lib/game/art/pose';
import { LEG_SIZE } from '../lib/game/art/geometry';

import { withMediumPrecision } from './support/medium-precision';

function show() {
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    y: -265,
    reactive: true,
    launched: true,
    vx: 450,
    vy: -50,
    flaps: 0,
    crew: boardingOrder('farm', 1),
  });
  const pony = new Container();
  const head = new Sprite(Texture.WHITE);
  head.position.set(46, -26);
  pony.addChild(head);
  const stage = {
    pony,
    ponyParts: {
      head,
      backLeg2: new Sprite({
        x: -40,
        y: 5,
        rotation: Math.PI / 2,
        height: LEG_SIZE.height,
      }),
    },
    zoom: 0.7,
    budget: { density: 0.71 },
    framing: { safeTop: 65, ground: 490, subjectZoom: 1.2 },
    world: { x: 120, y: 260 },
    w: 320,
    h: 540,
    gentle: false,
    reduced: false,
  };
  const air = withMediumPrecision(() => new Airshow(hecklers()));
  function picture(state = s) {
    air.draw(stage, state);
    if (!air.view.visible) return [];
    const props = air.view.children
      .flatMap((c) => c.children)
      .filter((p): p is Sprite => p instanceof Sprite && p.visible);
    return props.map((p) => ({
      key: p.texture.source.label,
      x: p.x,
      y: p.y,
      w: p.width,
      a: p.rotation,
      alpha: p.alpha,
    }));
  }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) stepGame(s);
  }
  return { s, stage, advance, air, picture };
}
void test('a honk squashes the nose and pushes a duck trumpet through the muzzle, spit leaves it', () => {
  const { s, stage, advance, air, picture } = show();
  const neutral = ponyPose(s, s.time);
  act(s, 'primary');
  advance(10);
  const horn = picture().find((p) => p.key === 'duckHorn');
  assert.ok(horn && horn.x > stage.ponyParts.head.x && horn.w > 40);
  const live = ponyPose(s, s.time);
  assert.ok(Math.abs(live.headAngle - neutral.headAngle) > 0.14);
  act(s, 'primary');
  advance(8);
  const partial = picture();
  const released = partial.find((p) => p.key === 'snotRocket');
  assert.ok(released && released.w > 25);
  const saved = { ...s };
  advance(15);
  assert.ok(
    (picture().find((p) => p.key === 'snotRocket')?.x ?? 0) > released.x + 18,
  );
  assert.deepEqual(picture(saved), partial);
  assert.deepEqual(picture({ ...saved, phase: 'landing' }), []);
  assert.deepEqual(picture({ ...saved, phase: 'title' }), []);
  air.dispose();
});

void test('winding knocks the brain out, leaves both gestures visible on replay and respects reduced motion', () => {
  const { s, stage, advance, air, picture } = show();
  act(s, 'secondary');
  advance(9);
  act(s, 'secondary');
  act(s, 'primary');
  advance(17);
  const start = picture();
  const brain = start.find((p) => p.key === 'brainRunner');
  assert.ok(brain && brain.w > 40);
  assert.ok(start.some((p) => p.key === 'duckHorn'));
  const snapshot = { ...s, paused: true };
  advance(23);
  const next = picture().find((p) => p.key === 'brainRunner');
  assert.ok(next && Math.hypot(brain.x - next.x, brain.y - next.y) > 48);
  assert.deepEqual(picture(snapshot), start);
  stage.reduced = true;
  const reduced = picture();
  assert.ok(reduced.length && reduced.length <= 2);
  stage.gentle = true;
  assert.ok(picture().every((p) => p.key !== 'brainRunner'));
  stage.reduced = false;
  stage.gentle = false;
  advance(135);
  assert.deepEqual(picture(), []);
  air.dispose();
});

void test('both vault props stay on the moving pony, fork the jaws and retract even if the next pose is a crash', () => {
  const { s, stage, advance, air, picture } = show();
  Object.assign(s, {
    phase: 'approach',
    launchSpan: 970,
    launched: false,
    crew: undefined,
    y: -90,
    vy: -205,
  });
  act(s, 'primary');
  act(s, 'secondary');
  advance(12);
  const first = picture();
  const boot = first.find((p) => p.key === 'muleBoot');
  const top = first.find((p) => p.key === 'upperBite');
  const bottom = first.find((p) => p.key === 'lowerBite');
  assert.ok(boot && boot.x < -40 && boot.w > 40);
  assert.ok(top && bottom && top.x > 50 && top.a < bottom.a - 0.4);
  assert.ok(first.some((p) => p.key === 'muleJet'));
  stage.pony.rotation = Math.PI;
  const flip = picture().find((p) => p.key === 'muleBoot');
  assert.ok(flip && Math.abs(boot.x + flip.x) < 0.01);
  stage.pony.rotation = 0;
  const saved = { ...s, time: 4.4, sceneTime: s.time };
  advance(15);
  const squeeze = picture();
  assert.ok(squeeze.some((p) => p.key === 'madMolar'));
  assert.ok(
    (squeeze.find((p) => p.key === 'lowerBite')?.a ?? 2) < bottom.a - 0.24,
  );
  assert.deepEqual(picture({ ...s, phase: 'landing' }), []);
  assert.deepEqual(picture(saved), first);
  stage.reduced = true;
  assert.deepEqual(
    picture()
      .map((p) => p.key)
      .sort(),
    ['lowerBite', 'muleBoot', 'upperBite'],
  );
  advance(52);
  assert.deepEqual(picture(), []);
  air.dispose();
});

void test('a second snap lets the flying molar finish its arc through takeoff', (t) => {
  const { s, stage, advance, air, picture } = show();
  t.after(() => air.dispose());
  Object.assign(s, {
    phase: 'compression',
    launchSpan: 970,
    launched: false,
    crew: undefined,
    quality: 1,
  });
  const teeth = (state = s) =>
    picture(state).filter((p) => p.key === 'madMolar' || p.key === 'holyMolar');
  act(s, 'secondary');
  advance(38);
  const [first] = teeth();
  if (!first) assert.fail('Missing first tooth');
  assert.equal(first.alpha, 1);
  act(s, 'secondary');
  assert.deepEqual(teeth(), [first], 'keep the airborne tooth on a new bite');
  advance(10);
  act(s, 'secondary');
  advance(10);
  assert.equal(s.phase, 'flight');
  const held = { ...s, sceneTime: s.time, time: 99, paused: true };
  const pair = teeth();
  assert.equal(pair.length, 2, 'two true snaps, one repeat tap');
  const older = pair.find((p) => p.x > first.x);
  assert.ok(
    older && older.alpha < first.alpha,
    'the older tooth flies on and fades',
  );
  stage.budget.density = 0.34;
  stage.gentle = true;
  assert.deepEqual(
    teeth().map((p) => p.key),
    ['holyMolar', 'holyMolar'],
  );
  stage.reduced = true;
  assert.deepEqual(teeth(), []);
  stage.gentle = stage.reduced = false;
  advance(15);
  assert.equal(teeth().length, 1);
  advance(40);
  assert.deepEqual(teeth(), []);
  assert.deepEqual(teeth(held), pair, 'seek back across both throws');
});
