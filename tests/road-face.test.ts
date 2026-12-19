import test from 'node:test';
import assert from 'node:assert/strict';
import { Graphics, Mesh, Texture } from 'pixi.js';
import { withMediumPrecision } from './support/medium-precision';
import { CrashSkin } from '../lib/game/renderer/wreck/crash-skin';
import { stage } from './support/marker';
import { paintMarker } from '../lib/game/renderer/wreck-layer';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';

function tour() {
  const rig = stage();
  const { w, s, r } = rig;
  s.contentVersion = 10;
  r.w = 667;
  r.h = 375;
  r.hudInset = 82;
  r.captionInset = 86;
  r.zoom = 0.41;
  r.world.scale.set(0.41);
  r.world.position.set(252, 245);
  const show = crashLineup(boardingOrder('farm', 4), undefined, 4);
  show.antics = quiet;
  if (!show.bank) throw Error('No bank');
  show.bank.boosts = [
    { at: 5, points: 21000, chain: 6, bounces: 6, perfect: 6 },
  ];
  w.show = show;
  const head = w.bodies.find((b) => b.id === w.headId);
  if (!head) throw Error('Missing head');
  Object.assign(head, { w: 72, h: 76, y: -184, angle: 0.04 });
  return rig;
}

void test('a loaded sixth bounce visibly bunches the face and stretches it out as the jet catches', () => {
  const { w, paint, sprite, r } = tour();
  const size = (age: number) => {
    w.time = 5 + age;
    const before = JSON.stringify(w);
    paint();
    const head = sprite(12);
    assert.equal(JSON.stringify(w), before);
    return { width: head.width * r.zoom, height: head.height * r.zoom };
  };
  const normal = size(-0.21);
  const squat = size(0.095);
  const taut = size(0.285);
  assert.ok(normal.width >= 48, JSON.stringify(normal));
  assert.ok(squat.height > normal.height * 1.14, 'puff up');
  assert.ok(taut.width > normal.width * 1.14, 'catch the jet');
  assert.deepEqual(size(0.095), squat);
  assert.deepEqual(size(0.87), normal);
  r.reduced = true;
  assert.deepEqual(size(0.095), normal);
  assert.deepEqual(size(0.285), normal);
});

void test('a spent fist and a fart push the same real jaw in opposite directions and respect the earlier film', () => {
  const { paint, r, s, w, sprite } = tour();
  if (!w.show) throw Error('No show');
  const sample = (age: number) => {
    w.time = 6 + age;
    paint();
    const head = sprite(12);
    return [head.width * r.zoom, head.height * r.zoom, head.rotation];
  };
  const rest = sample(0.09);
  w.show.antics = { ...quiet, punchAt: 6 };
  const punch = sample(0.09);
  w.show.antics = { ...quiet, gasAt: 6 };
  const fart = sample(0.09);
  assert.notDeepEqual(punch, rest);
  assert.notDeepEqual(fart, punch);
  assert.ok((punch[2] ?? 0) > (fart[2] ?? 0));
  s.contentVersion = 9;
  const old = sample(0.09);
  assert.ok((old[0] ?? 0) < 40);
  assert.deepEqual(sample(0.74), old);
});

void test('eject hands the locator to the living face exactly once, with the flat stroke as a fallback', () => {
  const { w, s, r } = tour();
  const line = r.actors.getChildByLabel('player-silhouette');
  if (!line) throw Error('Missing outline');
  const trace = (id: number) => {
    w.focusId = id;
    paintMarker(r, s, true);
    return line.visible;
  };
  assert.ok(trace(12));
  r.appCreated = true;
  Object.assign(r.app, { renderer: { gl: {} } });
  assert.ok(trace(0));
  assert.equal(trace(12), false);
  assert.ok(trace(7));
  assert.equal(trace(12), false);
  r.app.stage.destroy({ children: true });
});

void test('the loose head follows WebGL changes after its first appearance', (t) => {
  const { r, paint, sprite } = tour();
  t.after(() => r.app.stage.destroy({ children: true }));
  const context = { webGLVersion: 2 };
  r.appCreated = true;
  Object.assign(r.app, { renderer: { gl: {}, context } });
  for (const version of [2, 1, 2]) {
    context.webGLVersion = version;
    withMediumPrecision(() => paint());
    const cut = sprite(12).getChildByLabel('buttercup-ink');
    if (!(cut instanceof Mesh)) assert.fail('Missing outline');
    assert.equal(
      cut.shader.glProgram.vertex.startsWith('#version 300 es'),
      version === 2,
    );
  }
});

void test('the same mesh carries a delayed chin and a trailing mane through a roll, reduced motion and a rewind', (t) => {
  const { w, r } = tour();
  t.after(() => r.app.stage.destroy({ children: true }));
  r.zoom = 1;
  Object.assign(r.app, { renderer: { gl: {} } });
  const jaw = w.bodies.find((b) => b.id === w.headId);
  if (!jaw || !w.show) assert.fail('No rider');
  const head = new CrashSkin();
  t.after(() => head.destroy());
  head.fit(Texture.WHITE, 72, 76);
  withMediumPrecision(() => head.bend(w, jaw, false, r));
  const ink = head.getChildByLabel('buttercup-ink');
  if (!(ink instanceof Mesh)) assert.fail('Missing outline');
  const points = ink.geometry.getBuffer('aPosition');
  const upload = t.mock.method(points, 'update');
  const { uniforms } = ink.shader.resources.edgeInk;
  const toss = uniforms.uToss;
  assert.ok(
    toss instanceof Float32Array,
    'the jaw and mane need independent motion',
  );
  const draw = (time: number, reduced = false) => {
    w.time = time;
    head.bend(w, jaw, reduced, r);
    assert.equal(uniforms.uToss, toss);
    return Array.from(toss);
  };
  const still = [0, 0, 0, 0];
  assert.deepEqual(draw(6), still);
  w.show.antics = { ...quiet, gloveAt: 6, punchAt: 6 };
  const shut = draw(6.1);
  assert.ok((shut[3] ?? 0) < -0.04, 'uppercut closes the mouth');
  assert.ok((draw(6.26)[3] ?? 0) > 0.01, 'lower jaw swings back');
  assert.deepEqual(draw(6.1), shut);
  w.show.antics = { ...quiet, devilAt: 6, gasAt: 6 };
  assert.ok((draw(6.15)[3] ?? 0) > 0.05, 'exhaust blows it open');
  assert.deepEqual(draw(6.15, true), still);
  w.velocityX = 1600;
  head.rotation = 0;
  const swept = draw(7);
  assert.ok((swept[0] ?? 0) < -0.025);
  head.rotation = Math.PI;
  assert.ok((draw(7)[0] ?? 0) > 0.025, 'air always comes from down the track');
  head.rotation = 0;
  assert.deepEqual(draw(7), swept);
  w.velocityX = -1600;
  const reverse = draw(7 + 1 / 60);
  assert.ok(
    (reverse[0] ?? 0) - (swept[0] ?? 0) < 0.065,
    'a reversal should not teleport the tuft across the ear',
  );
  assert.deepEqual(draw(7, true), still);
  assert.equal(upload.mock.callCount(), 0);
  assert.equal(head.getChildByLabel('buttercup-ink'), ink);
});

void test('the fourth bounce clears both eyes on a small phone and keeps all eighteen stars', (t) => {
  const { r, s, w, paint, sprite } = tour();
  const bank = w.show?.bank;
  if (!bank) assert.fail('Missing bank');
  t.after(() => {
    r.breakout.detachAll();
    r.app.stage.destroy({ children: true });
  });
  r.w = 568;
  r.h = 255;
  r.hudInset = 80;
  r.captionInset = 23;
  r.zoom = 0.281;
  r.world.scale.set(r.zoom);
  r.world.position.set(237, 190);
  w.focusId = w.headId;
  w.focusY = -184;
  const at = 541 / 120;
  bank.untimed = true;
  bank.turn = 4;
  bank.last = { at, points: 100, grade: 'perfect', delta: 0 };
  const encore = r.cast.encore;
  const pop = encore.view.getChildByLabel('star-pop');
  if (!pop) assert.fail('Missing burst');
  const draw = (age: number) => {
    w.time = at + age;
    paint();
    const shot = r.cast.measure(r, s);
    if (!shot?.face) assert.fail('Missing live face');
    encore.draw({ ...shot, live: true }, w, r.reduced, 1);
    r.breakout.follow(r, w, false, encore);
    r.breakout.sortRenderLayerChildren();
  };
  draw(0);
  const face = sprite(12);
  const stars = pop.children.filter((star) => star.visible);
  assert.equal(pop.visible, true);
  assert.equal(stars.length, 18);
  const layers = r.breakout.renderLayerChildren;
  const behind =
    layers.includes(pop) && layers.indexOf(pop) < layers.indexOf(face);
  for (const [u, v] of [
    [0.63, 0.57],
    [0.8, 0.52],
  ] as const) {
    const eye = face.toGlobal({
      x: (u - 0.5) * face.texture.width,
      y: (v - 0.5) * face.texture.height,
    });
    const covered = stars.some(
      (star) =>
        star instanceof Graphics && star.containsPoint(star.toLocal(eye)),
    );
    assert.ok(behind || !covered, 'bounce stars over the live eye');
  }
  assert.equal(behind, true);
  const start = stars.map((star) => [star.x, star.y]);
  assert.ok(stars.every((star) => Math.hypot(star.x, star.y) > 12));
  const first = stars[0];
  if (!first) assert.fail('Missing lead star');
  const launch = first.x;
  draw(0.12);
  assert.ok(first.x > launch);
  draw(0.56);
  assert.equal(pop.visible, false);
  draw(0);
  assert.deepEqual(
    stars.map((star) => [star.x, star.y]),
    start,
  );
  r.reduced = true;
  draw(0.01);
  assert.equal(pop.visible, false);
});

void test('a turning patient flattens against the road without flipping through the grinder', (t) => {
  const { w, paint, sprite, r, hat } = stage();
  t.after(() => {
    r.app.stage.destroy({ children: true });
  });
  r.w = 670;
  r.h = 490;
  const ribs = w.bodies.find((b) => b.id === 0);
  const jaw = w.bodies.find((b) => b.id === 12);
  if (!ribs || !jaw) assert.fail('Missing patient');
  const press = {
    effect: 'mangle' as const,
    at: 5,
    duration: 0.4,
    x: 100,
    y: -50,
    seed: 7,
    size: 131,
    facing: 1,
    sockets: [ribs.id, 91],
  };
  const pose = (angle: number, progress: number, id = ribs.id) => {
    ribs.angle = jaw.angle = angle;
    w.time = press.at + progress * press.duration;
    paint();
    const part = sprite(id);
    part.updateLocalTransform();
    const { a, b, c, d } = part.localTransform;
    return { a, b, c, d, y: part.y };
  };
  w.sketches = [press];
  const left = pose(-Math.PI + 0.001, 0.64);
  const right = pose(Math.PI - 0.001, 0.64);
  assert.ok(
    Math.hypot(left.a - right.a, left.b - right.b) < 1,
    'a continuous turn across the angle wrap',
  );
  assert.ok(left.a < 0 && right.a < 0);
  const angle = 2.28;
  const free = pose(angle, 1);
  const flat = pose(angle, 0.32);
  assert.ok(Math.abs(flat.a - free.a * 1.91) < 1e-6);
  assert.ok(Math.abs(flat.c - free.c * 1.91) < 1e-6);
  assert.ok(Math.abs(flat.b - free.b * 0.23) < 1e-6);
  assert.ok(Math.abs(flat.d - free.d * 0.23) < 1e-6);
  assert.ok(flat.y > free.y);
  assert.deepEqual(pose(angle, 0), free);
  assert.deepEqual(pose(angle, 0.32), flat);
  w.sketches = [press, { ...press, effect: 'treads', sockets: [jaw.id, 91] }];
  const cheek = pose(angle, 0.32, jaw.id);
  assert.equal(hat.skew.x, sprite(jaw.id).skew.x);
  assert.notEqual(hat.skew.x, 0);
  w.sketches = [...w.sketches, { ...press, effect: 'pleats' }];
  const twice = pose(angle, 0.32);
  assert.ok(Math.abs(twice.b - flat.b * 0.23) < 1e-6);
  assert.deepEqual(pose(angle, 0.32, jaw.id), cheek);
  r.reduced = true;
  assert.deepEqual(pose(angle, 0.32), free);
  assert.equal(hat.skew.x, 0);
});
