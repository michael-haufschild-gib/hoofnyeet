import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Graphics, Sprite, Texture, TextureSource } from 'pixi.js';
import { LEG_HIPS, LEG_SIZE } from '../lib/game/art/geometry';
import { RenderBudget } from '../lib/game/art/render-budget';
import metrics from '../lib/game/art-metrics.json';
import { Radiograph } from '../lib/game/effects/radiology';
import { GameRenderer } from '../lib/game/renderer';
import { poseHorse } from '../lib/game/renderer/pony-rig';
import {
  buildActors,
  buildEquipment,
  buildSceneGraph,
} from '../lib/game/renderer/scene-build';
import { createGame } from '../lib/game/simulation';

function texture(label: string, width: number, height: number) {
  return new Texture({ label, source: new TextureSource({ width, height }) });
}

function rig(t: TestContext) {
  Object.assign(globalThis, {
    document: { createElement: () => new EventTarget() },
  });
  const r = new GameRenderer(document.createElement('canvas'), 1);
  r.textures = Object.fromEntries(
    Object.entries(metrics).map(([name, m]) => [
      name,
      texture(name, m.width, m.height),
    ]),
  );
  Object.assign(r, {
    headwear: { fit() {} },
    perkEffects: { attached: new Container(), front: new Container() },
  });
  buildSceneGraph(r);
  buildActors(r);
  buildEquipment(r);
  const x = new Radiograph(r.textures);
  r.actors.addChildAt(x.view, r.actors.getChildIndex(r.pony) + 1);
  // Backdrop textures arrive after the scene graph in normal play.
  r.textures.heart = texture('heart', 166, 256);
  r.textures['xray-head'] = texture('xray-head', 210, 254);
  const s = createGame();
  s.phase = 'flight';
  s.x = 1600;
  s.y = -180;
  s.phaseTime = 0.4;
  s.equipment = ['wings', 'beans', 'rocket'];
  function draw(age: number) {
    r.pony.visible = true;
    poseHorse(r, s, 3.2);
    x.draw(r, age);
  }
  function part(label: string) {
    const p = x.view.getChildByLabel(label, true);
    if (!p) assert.fail('Missing part ' + label);
    return p;
  }
  t.after(() => {
    r.app.stage.destroy({ children: true });
    for (const source of Object.values(r.textures)) source.destroy(true);
  });
  return { x, r, s, part, draw };
}

function visible(p: Container, out: Container[] = []) {
  if (!p.visible || p.alpha <= 0) return out;
  out.push(p);
  for (const child of p.children) visible(child, out);
  return out;
}

function matrix(p: Container) {
  return [p.x, p.y, p.rotation, p.scale.x, p.scale.y, p.alpha, p.tint];
}

function close(got: number, want: number) {
  assert.ok(Math.abs(got - want) < 0.001, got + ' ≠ ' + want);
}

void test('the skeleton follows the exact flip, squash, hip and neck without moving the fitted rig', (t) => {
  const { x, r, s, draw, part } = rig(t);
  for (const phase of ['runup', 'compression', 'approach', 'flight'] as const) {
    s.phase = phase;
    for (let i = 0; i <= 12; i++) {
      s.flipActive = phase === 'flight';
      s.flipProgress = i / 12;
      s.flapPose = i / 30;
      s.rotation = s.flipActive ? s.flipProgress * Math.PI * 2 : 0;
      s.x += 29;
      draw(-1);
      const reference = Object.values(r.ponyParts).map(matrix);
      const bounds = r.pony.getLocalBounds().clone();
      x.draw(r, 0.49);
      assert.equal(r.pony.visible, false);
      assert.deepEqual(matrix(x.view), matrix(r.pony));
      assert.deepEqual(r.pony.getLocalBounds().clone(), bounds);
      assert.deepEqual(Object.values(r.ponyParts).map(matrix), reference);
      for (const key of ['head', ...LEG_HIPS.map((h) => h.key)]) {
        const base = r.ponyParts[key];
        if (!base) assert.fail('Missing posed ' + key);
        const target = part('xray-' + key);
        assert.deepEqual(
          [target.x, target.y, target.rotation],
          [base.x, base.y, base.rotation],
        );
      }
    }
  }
});

void test('two distinct cardiac beats climb the ribs before sinking back behind them', (t) => {
  const { x, draw, part } = rig(t);
  const heart = part('angry-heart');
  function beat(age: number) {
    draw(age);
    return { y: heart.y, height: heart.height };
  }
  draw(0);
  const onset = visible(x.view)
    .filter((p) => p instanceof Sprite)
    .map((p) => p.texture.label);
  assert.ok(onset.includes('skeletal-torso'));
  assert.ok(onset.includes('xray-head'));
  assert.ok(onset.includes('heart'));
  const first = beat(0.29),
    rest = beat(0.43),
    second = beat(0.55);
  assert.ok(first.height > rest.height + 12);
  assert.ok(second.height > first.height + 6);
  assert.ok(second.y < first.y && first.y < rest.y);
  assert.ok(second.height > 76);
  draw(1.08);
  assert.equal(visible(x.view).includes(heart), false);
});

void test('both optic springs break the silhouette, hang apart and return to their own sockets', (t) => {
  const { draw, part } = rig(t);
  const eye = part('near-eye'),
    far = part('far-eye');
  draw(0);
  const start = [matrix(eye), matrix(far)];
  draw(0.23);
  assert.ok(eye.x > 43 && far.x > 29);
  assert.ok(eye.y - far.y > 28);
  assert.ok(eye.width > 26 && far.width > 20);
  assert.equal(part('near-spring').visible, true);
  draw(0.74);
  assert.ok(eye.x > 30);
  draw(1.1);
  [eye, far].forEach((p, i) =>
    matrix(p).forEach((v, k) => close(v, start[i]?.[k] ?? NaN)),
  );
  assert.equal(part('near-spring').visible, false);
  assert.equal(part('far-spring').visible, false);
});

void test('negative ages, the final crossfade and wreck frames cannot leave a second pony', (t) => {
  const { x, r, draw } = rig(t);
  draw(0.65);
  assert.equal(r.pony.visible, false);
  draw(1.2);
  assert.equal(r.pony.visible, true);
  assert.ok(x.view.alpha > 0 && x.view.alpha < 1);
  for (const age of [1.27, 4, -0.01, NaN]) {
    draw(age);
    assert.equal(r.pony.visible, true);
    assert.equal(x.view.visible, false);
  }
  r.pony.visible = false;
  x.draw(r, 0.3);
  assert.equal(x.view.visible, false);
  assert.equal(r.pony.visible, false);
});

void test('rewinding across density changes reuses the same nodes and exact poses without filters', (t) => {
  const { x, r, draw } = rig(t);
  draw(0.56);
  const full = visible(x.view);
  const before = full.map(matrix);
  for (const age of [0.95, 0.12, 1.25, 0, -1]) draw(age);
  for (let i = 0; i < 160; i++) r.budget.sample(0.06, true);
  draw(0.56);
  assert.equal(r.budget.density, 0.35);
  const low = visible(x.view);
  assert.ok(low.length < full.length);
  assert.equal(low.filter((p) => p.label.endsWith('-eye')).length, 2);
  assert.equal(low.filter((p) => p.label === 'angry-heart').length, 1);
  r.budget = new RenderBudget(1);
  draw(0.56);
  const after = visible(x.view);
  assert.equal(full.length, after.length);
  assert.deepEqual(after.map(matrix), before);
  for (const [i, p] of after.entries()) {
    assert.equal(p, full[i]);
    assert.equal(p.filters?.length ?? 0, 0);
    if (p instanceof Graphics) assert.notEqual(p.context.batchMode, 'no-batch');
  }
});

void test('gentle shows the terrified egg and its driver with no exposed anatomy or loose eyes', (t) => {
  const { x, r, draw } = rig(t);
  draw(0.22);
  r.gentle = true;
  draw(0.55);
  const sprites = visible(x.view).filter((p) => p instanceof Sprite);
  assert.equal(r.pony.visible, true);
  assert.deepEqual(
    sprites
      .map((p) => p.texture.label ?? '')
      .sort((a, b) => a.localeCompare(b)),
    ['eggatha', 'panicEgg'],
  );
  const egg = sprites.find((p) => p.texture.label === 'panicEgg');
  if (!egg) assert.fail('Expected the emergency egg');
  const peak = egg.y;
  draw(0.11);
  assert.ok(egg.y > peak + 20);
});

void test('reduced motion holds a single readable drawing in either setting', (t) => {
  const { x, r, draw } = rig(t);
  r.reduced = true;
  for (const gentle of [true, false]) {
    r.gentle = gentle;
    draw(0.32);
    const pose = visible(x.view).map(matrix);
    assert.ok(pose.length > 3);
    for (const age of [0.05, 0.29, 0.55, 0.84, 1.04]) {
      draw(age);
      assert.deepEqual(visible(x.view).map(matrix), pose);
    }
  }
});

void test('a beating heart can buckle each knee without dragging the illustrated sole through the floor', (t) => {
  const { part, draw, s } = rig(t);
  s.phase = 'runup';
  for (const hip of LEG_HIPS) {
    const leg = part('xray-' + hip.key);
    const shin = leg.getChildByLabel('shin');
    if (!(shin instanceof Sprite)) assert.fail('Missing lower leg');
    const { source, frame } = shin.texture;
    const hind = hip.key.startsWith('back');
    // Sole centre measured on the original atlas, independent of knee crop.
    const sole = {
      x:
        (hind ? 0.582 : 0.584) * source.width -
        frame.x -
        shin.anchor.x * frame.width,
      y:
        (hind ? 0.977 : 0.978) * source.height -
        frame.y -
        shin.anchor.y * frame.height,
    };
    const knees: number[] = [];
    for (const age of [0, 0.29, 0.43, 0.55, 0.92]) {
      draw(age);
      knees.push(shin.x);
      const foot = leg.toLocal(sole, shin);
      close(foot.x, 2.3);
      close(foot.y, (0.982 - LEG_SIZE.anchorY) * LEG_SIZE.height);
    }
    assert.ok(Math.max(...knees) - Math.min(...knees) >= 2.9);
  }
});

void test('the lazy backdrop can arrive after posing without putting eyes over a missing skull', (t) => {
  const { x, r, draw } = rig(t);
  const skull = r.textures['xray-head'];
  if (!skull) assert.fail('Expected skull master');
  delete r.textures['xray-head'];
  draw(0.55);
  assert.equal(r.pony.visible, true);
  assert.equal(
    visible(x.view).filter((p) => p.label.endsWith('-eye')).length,
    0,
  );
  r.textures['xray-head'] = skull;
  draw(0.55);
  assert.equal(r.pony.visible, false);
  assert.equal(
    visible(x.view).filter((p) => p.label.endsWith('-eye')).length,
    2,
  );
});

void test('tearing down repeated rig slices releases their subscriptions without destroying shared textures', (t) => {
  const { x, r, draw } = rig(t);
  draw(0.55);
  const pieces = visible(x.view)
    .filter((p) => p instanceof Sprite)
    .filter((p) => ['thigh', 'shin', 'kneecap'].includes(p.label))
    .map((p) => p.texture);
  const shared = Object.values(r.textures);
  assert.equal(pieces.length, 12);
  for (const tile of pieces)
    assert.ok(shared.some((sprite) => sprite.source === tile.source));
  x.view.destroy({ children: true });
  assert.equal(pieces.filter((p) => p.destroyed).length, pieces.length);
  assert.equal(
    shared.filter((p) => p.destroyed || p.source.destroyed).length,
    0,
  );
});

void test('idle X-rays detach the rig until a valid strike and release parked knee tiles on teardown', (t) => {
  const { x, r, draw, part } = rig(t);
  draw(0.55);
  const heart = part('angry-heart');
  const knee = part('kneecap');
  if (!(knee instanceof Sprite)) assert.fail('Missing knee tile');
  const tile = knee.texture;
  const source = tile.source;
  let exits = 0;
  x.view.on('childRemoved', () => exits++);
  draw(0.71);
  assert.equal(exits, 0);
  draw(1.27);
  assert.equal(x.view.children.length, 0);
  draw(0.55);
  assert.equal(part('angry-heart'), heart);
  assert.equal(part('kneecap'), knee);
  assert.equal(tile.destroyed, false);
  r.pony.visible = true;
  const { pony, budget, gentle, reduced } = r;
  x.draw({ pony, budget, gentle, reduced, ponyParts: {} }, 0.55);
  assert.equal(x.view.children.length, 0);
  x.view.destroy({ children: true });
  assert.equal(heart.destroyed, true);
  assert.equal(tile.destroyed, true);
  assert.equal(source.destroyed, false);
});
