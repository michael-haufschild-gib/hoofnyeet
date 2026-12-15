import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Mesh } from 'pixi.js';
import { createGame } from '../lib/game/game-state';
import { theatre } from './renderer-theatre';

async function rig(t: TestContext) {
  const { r } = theatre(t);
  await r.load();
  const s = createGame();
  s.phase = 'runup';
  s.weather = { since: 0, burning: 1.47 };
  s.x = 970;
  s.speed = 308;
  r.w = 438;
  r.h = 820;
  r.hudInset = 88;
  r.pony.position.set(s.x, 0);
  r.zoom = 0.69;
  r.world.scale.set(r.zoom);
  r.world.position.set(-497, 661);
  const wet = r.world.getChildByLabel('weather-reflection');
  const rain = r.scene.getChildByLabel('weather-downpour', true);
  const burner = r.scene.getChildByLabel('weather-on-fire', true);
  if (!(wet instanceof Mesh && rain instanceof Mesh && burner instanceof Mesh))
    assert.fail('Rain must touch down on the running lane');
  const draw = (time: number) => r.weather?.draw(r, s, time, r.world.y);
  return { r, s, draw, rain, wet, burner };
}

void test('rain pools where the slanted column meets the lane and never covers the jump mark', async (t) => {
  const { r, s, draw, rain, wet } = await rig(t);
  assert.ok(r.world.getChildIndex(wet) > r.world.getChildIndex(r.terrain));
  assert.ok(r.world.getChildIndex(wet) < r.world.getChildIndex(r.track));
  assert.ok(wet.geometry.indexBuffer.data instanceof Uint16Array);
  const portrait = r.textures.barometer?.source;
  assert.ok(portrait && wet.shader?.resources.uPortraits === portrait);
  draw(0.06);
  assert.equal(wet.visible, false);
  draw(3.02);
  assert.equal(wet.visible, true);
  assert.notEqual(r.terrain.tint, 0xffffff);
  assert.notEqual(r.crowdLayer.tint, 0xffffff);
  const point = wet.x;
  const tint = r.terrain.tint;
  const gutter = () => rain.x + Math.tan(rain.skew.x) * (r.world.y - rain.y);
  const puddle = () => r.world.x + r.zoom * wet.x;
  assert.ok(Math.abs(gutter() - puddle()) < 0.01);
  assert.ok(wet.y > 0 && wet.y < 22);
  const event = s.weather;
  s.weather = {
    since: 0,
    burning: 1.47,
    strike: 3.2,
    reversal: 4.4,
    soaked: 4.97,
  };
  draw(5.27);
  assert.ok(Math.abs(gutter() - puddle()) < 0.01);
  draw(8.21);
  assert.equal(wet.visible, false);
  assert.equal(r.terrain.tint, 0xffffff);
  s.weather = event;
  draw(3.02);
  assert.equal(wet.x, point);
  assert.equal(r.terrain.tint, tint);
  r.reset();
  assert.equal(wet.visible, false);
  assert.equal(r.terrain.tint, 0xffffff);
  assert.equal(r.crowdLayer.tint, 0xffffff);
  const indices = wet.geometry.indexBuffer;
  r.dispose();
  assert.equal(indices.destroyed, true);
});

void test('one flash lights the road and a return strike lights it again, with a stable reduced-motion wash', async (t) => {
  const { r, s, draw, burner } = await rig(t);
  s.phase = 'flight';
  s.weather = {
    since: 0,
    burning: 1.75,
    strike: 3.1,
    reversal: 4.36,
    soaked: 4.92,
  };
  draw(3.04);
  const dark = r.terrain.tint;
  const short = Math.abs(burner.scale.x);
  r.framing = {
    x: 0,
    y: 0,
    zoom: r.zoom,
    ground: 661,
    safeTop: 88,
    subjectTop: 330,
    subjectZoom: r.zoom * 1.6,
  };
  draw(3.21);
  assert.ok(r.terrain.tint > dark);
  assert.ok(Math.abs(burner.scale.x) > short);
  draw(3.96);
  assert.equal(r.terrain.tint, dark);
  draw(4.51);
  assert.ok(r.terrain.tint > dark);
  r.reduced = true;
  draw(3.21);
  assert.equal(r.terrain.tint, dark);
  s.weather = undefined;
  draw(3.21);
  assert.equal(r.terrain.tint, 0xffffff);
  r.dispose();
});

void test('light from both ends of the bolt and the burning tail lands on the painted set without a second camera', async (t) => {
  const { r, s, draw } = await rig(t);
  s.phase = 'flight';
  s.weather = { since: 0, burning: 1.51, strike: 3.1, reversal: 4.36 };
  r.bgSprites[0].position.set(0, 0);
  r.bgSprites[0].setSize(1200, 900);
  const scene = r.scenery;
  if (!scene) assert.fail('No scenery');
  const paper = scene.view.shader?.resources.paper;
  const arc = paper?.uniforms.uChannel;
  const heat = paper?.uniforms.uEmber;
  if (!(arc instanceof Float32Array && heat instanceof Float32Array))
    assert.fail('No stage lighting');
  const snap = () => [...arc, ...heat];
  function illuminate(time: number) {
    s.sceneTime = time;
    scene?.draw(s, 1);
    const shot = draw(time);
    scene?.light(shot);
    return shot;
  }
  const shot = illuminate(3.22);
  if (!shot) assert.fail('missing launch flash');
  const picture = snap();
  const span = Math.max(r.w, r.h * 0.55);
  assert.ok(Math.abs((arc[0] ?? NaN) * span - shot.cloud.x) < 0.001);
  assert.ok(Math.abs((arc[2] ?? NaN) * span - shot.crown.x) < 0.001);
  assert.ok((heat[2] ?? 0) > 0.97);
  assert.ok((heat[3] ?? 0) > 0.95);
  illuminate(3.88);
  assert.equal(heat[2], 0);
  assert.ok((heat[3] ?? 0) > 0.95);
  illuminate(4.49);
  assert.ok((heat[2] ?? 0) < -0.94);
  illuminate(3.22);
  assert.deepEqual(snap(), picture);
  scene.light();
  assert.equal(heat[2], 0);
  assert.equal(heat[3], 0);
  r.dispose();
});
