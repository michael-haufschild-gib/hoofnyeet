import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Texture } from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { paintBackdrop } from '../lib/game/renderer/camera-stage';
import { paintProps } from '../lib/game/renderer/crowd-layer';
import { buildDecor, buildSceneGraph } from '../lib/game/renderer/scene-build';
import { createGame, land, TRACK } from '../lib/game/game-state';
import { pile } from './support/marker';

function film(width: number, height: number, version = 10) {
  const s = createGame();
  s.contentVersion = version;
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  const p = r.bgSprites[0];
  Object.assign(r, {
    w: width,
    h: height,
    zoom: 0.9,
    cameraY: -120,
    atmosphere: { view: new Container(), update() {} },
  });
  p.texture = Texture.WHITE;
  const sample = (m: number, after = false, follow = 67) => {
    s.phase = after ? 'landing' : 'flight';
    s.wreck = after ? pile() : null;
    s.distance = m;
    s.flightDistance = after ? 814 : m;
    s.impactX = TRACK.trampoline + 10 * s.flightDistance;
    s.x = s.impactX;
    r.cameraX = TRACK.trampoline + m * 10 + follow;
    paintBackdrop(r, s, s.time, false);
    assert.ok(p.x <= 0 && p.x + p.width >= width, 'no missing scenery');
    return p.x;
  };
  return { sample, r, s, p };
}

void test('the hills keep going the same way through fast flight, impact, transfer and rollout', () => {
  for (const [width, height] of [
    [320, 567],
    [375, 565],
    [667, 258],
    [1440, 720],
    [1200, 1600],
  ] as const) {
    const { sample, r } = film(width, height);
    let previous = sample(0);
    for (let m = 20; m <= 810; m += 10) {
      const x = sample(m);
      assert.ok(x < previous, 'reverse at ' + m);
      previous = x;
    }
    const contact = sample(814);
    assert.equal(sample(814, true, -78), contact);
    const boosted = sample(1564, true);
    const late = sample(2512, true);
    assert.ok(contact - boosted > width * 0.019);
    assert.ok(boosted - late > width * 0.01);
    assert.equal(sample(2512, true, -280), late, 'stationary pile');
    assert.ok(sample(59031, true) < late);
    assert.equal(sample(1564, true), boosted, 'seek');
    r.app.stage.destroy({ children: true });
  }
});

void test('reduced motion steadies the horizon and archived shows still use their original print', () => {
  const { r, sample } = film(320, 460);
  r.reduced = true;
  assert.equal(sample(121), sample(2047, true));
  const old = film(320, 460, 9);
  const x = old.sample(1271, true);
  assert.equal(old.sample(1781, true), x);
  const offset = old.p.width - old.r.w;
  assert.ok(
    Math.abs(x + offset / 2 + Math.sin(old.s.impactX / 4200) * offset * 0.28) <
      1e-6,
  );
  old.r.app.stage.destroy({ children: true });
  r.app.stage.destroy({ children: true });
});

void test('a rolling shot retraces the hills on recoil while the score stays put', (t) => {
  for (const [width, height] of [
    [320, 545],
    [915, 275],
    [1280, 760],
  ] as const) {
    const { r, p, sample } = film(width, height, 11);
    t.after(() => r.app.stage.destroy({ children: true }));
    const approach = sample(814, false, 0);
    assert.equal(sample(814, true, 0), approach);
    const peak = sample(814, true, 460);
    assert.ok(peak < approach);
    assert.equal(sample(860, true, 0), peak, 'a score change cannot pan');
    const back = sample(860, true, -104);
    assert.ok(back > peak && back < approach);
    assert.equal(sample(860, true, -460), approach);
    assert.equal(sample(860, true, -104), back, 'seek');
    const hill = (width * 0.5 - p.x) / p.width;
    const scale = p.width;
    r.zoom *= 1.8;
    sample(860, true, -104);
    assert.ok(p.width > scale && p.width < scale * 1.08);
    assert.ok(Math.abs((width * 0.5 - p.x) / p.width - hill) < 1e-9);
    r.reduced = true;
    const still = sample(860, true, -104);
    r.zoom = 0.25;
    assert.equal(sample(860, true, 770), still);
  }
});

void test('the same physical prop meets the rider on either side of a disaster change', (t) => {
  const { r, s } = film(320, 520, 11);
  buildSceneGraph(r);
  r.textures.cube = Texture.WHITE;
  buildDecor(r);
  t.after(() => r.app.stage.destroy({ children: true }));
  const teeth = new Texture({ source: Texture.WHITE.source });
  t.after(() => teeth.destroy(false));
  r.textures.jaws = teeth;
  s.phase = 'flight';
  s.reactive = true;
  s.wreck = null;
  s.x = TRACK.trampoline + 1100;
  r.zoom = 1;
  r.world.position.set(-s.x + 80, 435);
  paintProps(r, s, 0, false);
  const prop = r.courseProps[0];
  if (!prop?.visible) assert.fail('no first course prop');
  const mark = prop.x;
  assert.equal(prop.texture, teeth);
  land(s);
  assert.equal(s.disaster, 1);
  s.wreck = pile();
  s.distance += 230;
  paintProps(r, s, 0.7, false);
  assert.equal(prop.visible, true);
  assert.equal(prop.texture, teeth);
  assert.equal(prop.x, mark);
  s.contentVersion = 10;
  paintProps(r, s, 0.7, false);
  assert.equal(prop.texture, Texture.WHITE);
});
