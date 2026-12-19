import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DOMAdapter, Texture, TextureSource } from 'pixi.js';
import { Headwear } from '../lib/game/art/headwear';
import { drawJetstream } from '../lib/game/art/flight';
import { drawTrampoline } from '../lib/game/art/trampoline';
import { type BodyPose, type CrashFrame } from '../lib/game/catalogue/wreck';
import { createGame, jumpTarget, RINGS, TRACK } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import {
  paintAftermath,
  paintBestMarker,
  paintLanding,
  layoutLabels,
  prepareCourseLabels,
} from '../lib/game/renderer/course-layer';
import {
  paintProps,
  paintRings,
  paintShadows,
} from '../lib/game/renderer/crowd-layer';
import { buildDecor, buildSceneGraph } from '../lib/game/renderer/scene-build';
import { paintBodies, paintCrashHat } from '../lib/game/renderer/wreck-layer';

function body(id: number, x: number, y: number, part = 'cube'): BodyPose {
  return {
    id,
    part,
    x,
    y,
    w: 80,
    h: 40,
    angle: 0,
    tint: 0xffffff,
    alpha: 1,
    boss: false,
  };
}

function stage(t: TestContext) {
  // Neither the WebGL context nor font rasterization runs in this fixture.
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  r.w = 320;
  r.h = 520;
  r.world.position.set(0, 435);
  r.textures = {
    cube: Texture.WHITE,
    head: Texture.WHITE,
    'offended-head': Texture.WHITE,
  };
  buildSceneGraph(r);
  buildDecor(r);
  t.after(() => r.app.stage.destroy({ children: true }));
  const s = createGame();
  s.phase = 'landing';
  s.launched = true;
  const wreck: CrashFrame = {
    bodies: [],
    time: 5,
    kicks: 0,
    abilityReady: false,
    abilityAge: 2,
    focusX: 140,
    focusY: -59,
    havoc: 0,
    bossHits: 0,
    caption: '',
    flash: 0,
    synergy: '',
  };
  s.wreck = wreck;
  function sprite(id: number) {
    const p = r.bodySprites.get(id);
    if (!p) assert.fail('Missing pooled sprite ' + id);
    return p;
  }
  return { r, s, wreck, sprite };
}

void test('an offscreen body keeps its pooled sprite, takes the latest pose on return and retires on an equal-size rewind', (t) => {
  const { r, s, wreck, sprite } = stage(t);
  const plate = body(7, 1180, -80);
  wreck.bodies = [plate];
  paintBodies(r, s, true);
  const p = sprite(7);
  assert.equal(p.visible, false);
  assert.equal(p.texture, Texture.EMPTY);
  r.world.x = -980;
  plate.angle = 1.51;
  plate.tint = 0xb0c0d0;
  plate.alpha = 0.67;
  paintBodies(r, s, true);
  assert.equal(sprite(7), p);
  assert.equal(p.visible, true);
  assert.equal(p.texture, Texture.WHITE);
  assert.equal(p.tint, plate.tint);
  assert.equal(p.rotation, plate.angle);
  assert.equal(p.alpha, plate.alpha);
  r.world.x = 0;
  paintBodies(r, s, true);
  assert.equal(p.visible, false);
  wreck.bodies = [body(31, 1020, -50)];
  paintBodies(r, s, true);
  assert.equal(p.destroyed, true);
  assert.equal(sprite(31).visible, false);
  paintBodies(r, s, false);
  assert.equal(r.bodySprites.size, 0);
});

void test('a rotating plank whose centre passed an edge still paints its tip across camera shake and zoom', (t) => {
  const { r, s, wreck, sprite } = stage(t);
  const plank = body(12, 500, -100);
  plank.w = 12;
  plank.h = 192;
  plank.angle = Math.PI / 2;
  wreck.bodies = [plank];
  for (const [w, h, zoom] of [
    [320, 520, 0.35],
    [568, 216, 0.72],
    [1440, 750, 1.65],
  ] as const) {
    r.w = w;
    r.h = h;
    r.zoom = zoom;
    r.world.scale.set(zoom);
    const margin = zoom * 96;
    for (const side of [-1, 1]) {
      const x = side < 0 ? -margin : w + margin;
      r.world.position.set(
        x - plank.x * zoom + side * 6,
        h / 2 - plank.y * zoom,
      );
      paintBodies(r, s, true);
      assert.equal(sprite(12).visible, false);
      r.world.x -= side * 12;
      paintBodies(r, s, true);
      const p = sprite(12);
      assert.equal(p.visible, true);
      const box = p.getBounds();
      assert.ok(box.maxX > 0 && box.minX < w);
    }
  }
});

void test('a detached head remains a live socket when only a tall hat can reach the frame', (t) => {
  const { r, s, wreck, sprite } = stage(t);
  const head = body(13, 120, 121, 'head');
  wreck.headId = head.id;
  wreck.bodies = [head, body(14, 120, 200)];
  // Let Pixi probe a canvas without a WebGL context in this Node process.
  const adapter = DOMAdapter.get();
  t.after(() => DOMAdapter.set(adapter));
  DOMAdapter.set({
    ...adapter,
    createCanvas: () => ({
      width: 1,
      height: 1,
      getContext: () => null,
      dispatchEvent: () => true,
    }),
  });
  r.textures['party-cone'] = Texture.WHITE;
  r.outfit.hat = 'party';
  r.crashHeadwear = new Headwear(r.textures);
  t.after(() => r.crashHeadwear.dispose());
  const hat = r.crashHeadwear.view;
  r.actors.addChild(hat);
  paintBodies(r, s, true);
  paintCrashHat(r, s, 0, true);
  assert.ok(sprite(13).getBounds().minY > r.h);
  assert.ok(hat.visible && hat.getBounds().minY < r.h);
  assert.equal(sprite(13).visible, true);
  assert.equal(sprite(14).visible, false);
  wreck.headId = undefined;
  head.part = 'offended-head';
  head.x = 227;
  paintBodies(r, s, true);
  paintCrashHat(r, s, 1, true);
  assert.equal(hat.x, 227);
  assert.equal(sprite(13).visible, true);
});

void test('ground shadows survive an airborne source leaving view but skip zero-opacity and offscreen silhouettes', (t) => {
  const { r, s, wreck, sprite } = stage(t);
  r.world.y = 108;
  wreck.bodies = [
    body(1, 90, -300),
    body(2, 180, -404),
    body(3, -450, -27),
    body(4, -31, -12),
  ];
  paintProps(r, s, 0, false);
  paintBodies(r, s, true);
  paintShadows(r, s, true, 0);
  assert.equal(sprite(1).visible, false);
  assert.equal(r.shadow.context.instructions.length, 2);
  const box = r.shadow.getBounds();
  assert.ok(box.minX < 0 && box.maxX > 90 && box.maxX < 150);
  r.world.y = -14;
  paintShadows(r, s, true, 0);
  assert.equal(r.shadow.context.instructions.length, 0);
});

void test('a tall rotating course prop can peek into view even when its anchor and ground shadow cannot', (t) => {
  const { r, s } = stage(t);
  const tall = new Texture({
    source: new TextureSource({ width: 50, height: 200 }),
  });
  r.textures.jaws = tall;
  r.world.x = -(TRACK.trampoline + 1180) - 80;
  r.world.y = 490;
  paintProps(r, s, Math.PI / 3.6, false);
  const first = r.courseProps[0];
  if (!first) assert.fail('The first course marker is missing');
  assert.equal(first.texture, tall);
  assert.equal(first.visible, true);
  assert.ok(first.getBounds().maxX > 1);
  assert.equal(r.courseProps.filter((p) => p.visible).length, 1);
  paintShadows(r, s, true, 0);
  assert.equal(r.shadow.context.instructions.length, 0);
  r.world.x -= 80;
  paintProps(r, s, 1, false);
  assert.equal(first.visible, false);
  r.world.x += 160;
  s.disaster = 1;
  paintProps(r, s, 2, false);
  assert.equal(first.visible, true);
  assert.equal(first.texture, Texture.WHITE);
  const edge = r.w - r.world.x;
  paintShadows(r, s, false, edge + 49);
  assert.equal(r.shadow.context.instructions.length, 2);
  assert.ok(r.shadow.getBounds().maxX > r.w);
  paintShadows(r, s, false, edge + 60);
  assert.equal(r.shadow.context.instructions.length, 1);
  assert.ok(r.shadow.getBounds().maxX < 50);
  paintProps(r, s, 2, true);
  assert.equal(first.visible, false);
  tall.destroy(true);
});

void test('an unclaimed delivery ring survives a partial rim and disappears once collected or fully outside', (t) => {
  const { r, s, wreck } = stage(t);
  const first = RINGS[0],
    ring = r.ringSprites[0];
  if (!first || !ring) assert.fail('The first scoring ring is missing');
  r.world.x = -first.x - 79;
  paintRings(r, s, Math.PI / 6, false, false);
  assert.equal(ring.visible, true);
  assert.ok(ring.getBounds().maxX > 0);
  assert.equal(r.ringSprites.filter((p) => p.visible).length, 1);
  r.world.x -= 12;
  paintRings(r, s, Math.PI / 6, false, false);
  assert.equal(ring.visible, false);
  r.world.x += 90;
  wreck.time = 0.175;
  paintRings(r, s, 0, false, true);
  assert.equal(ring.alpha, 0.5);
  s.rings.push(0);
  paintRings(r, s, 0, false, false);
  assert.equal(ring.visible, false);
});

void test('the offscreen trampoline goes quiet while a pennant, green jump arrow or final lane chevron survives alone', (t) => {
  const { r, s } = stage(t);
  assert.equal(r.groundBase.context.batchMode, 'no-batch');
  r.world.x = -4100;
  const paint = () => {
    r.track.clear();
    drawTrampoline(r.track, s, false, r);
    return r.track.context.instructions.length;
  };
  assert.equal(paint(), 0);
  r.world.x = -TRACK.trampoline - 149;
  assert.ok(paint() > 30);
  assert.ok(r.track.getBounds().maxX > 0);
  s.phase = 'runup';
  s.speed = 670;
  s.x = jumpTarget(s).center;
  r.world.x = r.w - jumpTarget(s).start + 157;
  assert.ok(paint() > 0 && r.track.getBounds().minX < r.w);
  r.world.x = r.w - jumpTarget(s).center - 8;
  assert.ok(paint() > 6 && r.track.getBounds().minY < r.world.y - 170);
  r.world.x = 2500;
  assert.equal(paint(), 0);
});

void test('jetstream keeps a clipped arrow from the preceding cell without rebuilding distant contrails', (t) => {
  const { r, s } = stage(t);
  s.phase = 'flight';
  s.y = -315;
  drawJetstream(r.track, s, 100, 180, 0, true);
  assert.equal(r.track.context.instructions.length, 6);
  assert.ok(r.track.bounds.maxX > 100);
  r.track.clear();
  drawJetstream(r.track, s, 112, 259, 0, true);
  assert.equal(r.track.context.instructions.length, 0);
});

void test('the best pennant and broken finish rope remain visible after their poles cross the border', (t) => {
  const { r, s, wreck } = stage(t);
  r.best = 70;
  r.world.x = -(TRACK.trampoline + 700) - 40;
  paintBestMarker(r);
  assert.ok(r.track.getBounds().maxX > 0);
  r.track.clear();
  r.world.x -= 65;
  paintBestMarker(r);
  assert.equal(r.track.context.instructions.length, 0);
  const after = {
    id: 'fence',
    active: false,
    anchorX: -r.world.x - 85,
  } as const;
  wreck.aftermath = after;
  paintAftermath(r, s, 0, true);
  assert.ok(r.track.getBounds().maxX > 0);
  r.track.clear();
  r.world.x -= 30;
  paintAftermath(r, s, 0, true);
  assert.equal(r.track.context.instructions.length, 0);
});

void test('a dangling magnet keeps its widening rings in frame even beyond its narrower beam', (t) => {
  const { r, s, wreck } = stage(t);
  wreck.aftermath = { id: 'accordion', active: true, anchorX: -150, propId: 7 };
  wreck.bodies = [body(7, -150, -850)];
  paintAftermath(r, s, 6.6, true);
  assert.ok(r.track.getBounds().maxX > 0);
  r.track.clear();
  r.world.x = -500;
  paintAftermath(r, s, 6.6, true);
  assert.equal(r.track.context.instructions.length, 0);
});

void test('counter-scaled signs and a jump caption are culled by painted reach rather than their anchors', (t) => {
  const { r, s } = stage(t);
  prepareCourseLabels(r);
  r.zoom = 1.5;
  r.world.scale.set(r.zoom);
  for (const label of [...r.labels, r.landingLabel]) {
    const width = label === r.landingLabel ? 180 : 78;
    Object.defineProperties(label, {
      width: { get: () => width * label.scale.x },
      height: { get: () => 20 * label.scale.y },
    });
  }
  const [sign] = r.labels;
  if (!sign) assert.fail('Missing first course sign');
  s.launched = false;
  r.captionInset = 35;
  layoutLabels(r, s, false, 435);
  assert.ok(435 + (sign.y + sign.height / 2) * r.zoom < r.h - r.captionInset);
  r.world.x = -(TRACK.trampoline + 1000) * r.zoom - 27;
  layoutLabels(r, s, false, 435);
  assert.equal(r.labels.filter((p) => p.visible).length, 1);
  s.impactX = (-r.world.x - 144) / r.zoom;
  paintLanding(r, s, true);
  assert.equal(r.landingLabel.visible, true);
  assert.equal(r.track.context.instructions.length, 0);
  r.world.x -= 90;
  paintLanding(r, s, true);
  layoutLabels(r, s, false, 435);
  assert.equal(r.landingLabel.visible, false);
  assert.ok(r.labels.every((p) => !p.visible));
});
