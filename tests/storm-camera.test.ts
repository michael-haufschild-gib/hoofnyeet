import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Texture, TextureSource } from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { poseSubject, frameShot } from '../lib/game/renderer/camera-stage';
import {
  buildActors,
  buildEquipment,
  buildSceneGraph,
} from '../lib/game/renderer/scene-build';
import { Radiograph } from '../lib/game/effects/radiology';
import { PONY_BODY_Y } from '../lib/game/art/geometry';
import metrics from '../lib/game/art-metrics.json';
import { modifiers } from '../lib/game/content';
import { elapsed } from '../lib/game/weather/clock';
import { stormShot } from '../lib/game/weather/framing';
import {
  act,
  createGame,
  PHYSICS,
  STEP,
  stepGame,
  TRACK,
  type GameState,
} from '../lib/game/simulation';

const screens = [
  { w: 667, h: 310, hudInset: 80, minimum: 82 },
  { w: 320, h: 471, hudInset: 127, minimum: 78 },
  { w: 390, h: 727, hudInset: 130, minimum: 96 },
  { w: 1280, h: 615, hudInset: 115, minimum: 178 },
] as const;

function stage(t: TestContext) {
  const beforeDocument = globalThis.document;
  Object.assign(globalThis, {
    document: { createElement: () => new EventTarget() },
  });
  const r = new GameRenderer(document.createElement('canvas'), 1);
  const art = {
    ...metrics,
    'xray-head': { width: 210, height: 254 },
    heart: { width: 166, height: 256 },
  };
  for (const [label, { width, height }] of Object.entries(art))
    r.textures[label] = new Texture({
      source: new TextureSource({ width, height }),
      label,
    });
  Object.assign(r, {
    impactEffects: { shakeAt: () => 0 },
    headwear: { fit() {} },
    perkEffects: { attached: new Container(), front: new Container() },
  });
  buildSceneGraph(r);
  buildActors(r);
  buildEquipment(r);
  const ray = new Radiograph(r.textures);
  r.actors.addChild(ray.view);
  t.after(() => {
    Object.assign(globalThis, { document: beforeDocument });
    r.app.stage.destroy({ children: true });
    for (const texture of Object.values(r.textures)) texture.destroy(true);
  });
  function draw(s: GameState, dt: number) {
    r.pony.visible = true;
    const rig = poseSubject(r, s, s.time, false, false, s.x);
    const before = [r.pony.x, r.pony.y, r.pony.scale.x, r.pony.scale.y];
    frameShot(r, s, dt, s.time, rig);
    ray.draw(r, elapsed(s.time, s.weather?.strike));
    const after = [r.pony.x, r.pony.y, r.pony.scale.x, r.pony.scale.y];
    return { before, after };
  }
  return { r, ray, draw };
}

function launch(equipment: string[] = []) {
  const s = createGame();
  s.phase = 'compression';
  s.phaseTime = TRACK.compressionTime - STEP;
  s.x = TRACK.trampoline;
  s.speed = PHYSICS.maxSpeed;
  s.time = 4;
  s.quality = 1;
  s.equipment = equipment;
  s.mod = modifiers(equipment, s.world);
  s.flaps = s.maxFlaps = s.mod.maxFlaps;
  s.weather = { since: 0 };
  s.reactive = true;
  stepGame(s);
  return s;
}

void test('lightning reads at phone size without losing the terrain, bolt attachment or delivery line', (t) => {
  const { r, ray, draw } = stage(t);
  for (const screen of screens) {
    Object.assign(r, screen, { initialized: false });
    const s = launch();
    for (let i = 0; i < 131; i++) {
      draw(s, 1 / 60);
      const frame = r.framing;
      if (!frame || !s.weather) assert.fail('The launch needs a framed storm');
      assert.equal(r.pony.x, s.x);
      assert.ok(frame.ground <= screen.h - 46);
      assert.ok(Math.abs(frame.ground - r.world.y) < 0.001);
      assert.ok(frame.subjectTop >= screen.hudInset - 0.01);
      if (i === 13) assert.ok(r.pony.scale.x * r.zoom * 108 >= screen.minimum);
      if (i === 41) {
        const heart = ray.view.getChildByLabel('angry-heart', true);
        const skull = ray.view.getChildByLabel('startled-skull', true);
        if (!heart || !skull) assert.fail('Missing cutaway');
        const width = r.pony.scale.x * r.zoom * 108;
        assert.ok(width >= screen.minimum, screen.w + ' torso ' + width);
        assert.ok(heart.getBounds().height >= screen.minimum * 0.48);
        const head = stormShot(r, s, s.weather, s.time).crown;
        const pinned = skull.parent?.toGlobal({ x: -3, y: -26 });
        if (!pinned) assert.fail('Head lost its neck');
        assert.ok(Math.hypot(head.x - pinned.x, head.y - pinned.y) < 0.001);
      }
      if (i === 128)
        assert.ok(r.pony.scale.x * r.zoom * 108 >= screen.minimum * 0.76);
      stepGame(s);
      stepGame(s);
    }
  }
});

void test('gentle inspection leaves the actual spinning helmet, wings and aura inside the frame', (t) => {
  const { r, ray, draw } = stage(t);
  r.gentle = true;
  for (const screen of screens) {
    Object.assign(r, screen, { initialized: false });
    const s = launch(['rocket', 'heavy', 'wings', 'feather']);
    for (let i = 0; i < 20; i++) {
      act(s, 'secondary');
      draw(s, 1 / 15);
      const silhouette = r.pony.getBounds();
      assert.equal(r.pony.visible, true);
      if (i === 10) assert.equal(ray.view.visible, true);
      assert.ok(silhouette.minY >= screen.hudInset - 0.01);
      assert.ok(silhouette.minX >= 0 && silhouette.maxX <= screen.w);
      for (let tick = 0; tick < 8; tick++) stepGame(s);
    }
  }
});

void test('a somersault on the strike cannot fling either eyeball into the HUD or out of frame', (t) => {
  const { r, ray, draw } = stage(t);
  const eyes = ['near-eye', 'far-eye'].map((label) =>
    ray.view.getChildByLabel(label, true),
  );
  for (const screen of screens)
    for (const hz of [15, 60]) {
      Object.assign(r, screen, { initialized: false });
      const s = launch(['wings', 'feather', 'beans', 'tailwind']);
      while (s.phaseTime < 1.39) {
        act(s, 'primary');
        act(s, 'secondary');
        draw(s, 1 / hz);
        if (ray.view.visible)
          for (const eye of eyes) {
            if (!eye) assert.fail('Missing spring-loaded eye');
            const b = eye.getBounds();
            assert.ok(b.minX >= 0 && b.maxX <= screen.w);
            assert.ok(
              b.minY >= screen.hudInset - 0.01,
              screen.w + ' at ' + s.phaseTime + ' y=' + b.minY,
            );
            assert.ok(b.maxY < screen.h - 32);
          }
        for (let tick = 0; tick < 120 / hz; tick++) stepGame(s);
      }
    }
});

void test('reduced motion and earlier recordings keep original rig scale, while live paused footage stays exact', (t) => {
  const { r, draw } = stage(t);
  Object.assign(r, screens[0]);
  const s = launch();
  for (let i = 0; i < 88; i++) stepGame(s);
  const live = draw(s, 1 / 60);
  assert.notDeepEqual(live.before, live.after);
  assert.deepEqual(draw(s, 0).after, live.after);
  r.reduced = true;
  const calm = draw(s, 1 / 60);
  assert.deepEqual(calm.after, calm.before);
  r.reduced = false;
  delete s.weather;
  const old = draw(s, 1 / 60);
  assert.deepEqual(old.after, old.before);
});

void test('the second heartbeat clears the HUD mid-roll and the fire stays pinned until physical handoff', (t) => {
  const { r, ray, draw } = stage(t);
  for (const screen of screens) {
    Object.assign(r, screen, { initialized: false });
    const s = launch(['wings', 'feather', 'beans', 'tailwind']);
    let beating = false;
    while (s.phase === 'flight' && s.phaseTime < 20) {
      if (s.phaseTime >= 0.58) act(s, 'secondary');
      if (s.flaps && !s.flapCooldown) act(s, 'primary');
      draw(s, 1 / 60);
      const root = r.ponyParts.tail;
      if (!root || !s.weather)
        assert.fail('Expected a tail and a following storm');
      const flame = stormShot(r, s, s.weather, s.time).tail;
      // The atlas sprite is scaled to 43 × 65. Its socket is specified in
      // painted units while Pixi projects points in source texture units.
      const pin = root.toGlobal({ x: -3 / root.scale.x, y: -4 / root.scale.y });
      assert.ok(Math.hypot(flame.x - pin.x, flame.y - pin.y) < 0.001);
      assert.ok(
        Math.abs(r.pony.y - s.y) < 92,
        screen.w + ' contact at ' + s.phaseTime,
      );
      if (s.phaseTime > 0.675 && s.phaseTime < 0.715) {
        const bounds = ray.view.getBounds();
        assert.ok(bounds.minY >= screen.hudInset);
        assert.ok(bounds.maxY < r.world.y);
        beating = true;
      }
      if (s.y > -10) assert.ok(Math.abs(r.pony.y - s.y - PONY_BODY_Y) < 1);
      stepGame(s);
      stepGame(s);
    }
    assert.equal(beating, true);
    assert.equal(s.phase, 'landing');
  }
});

void test('a clear sky still frames every new act at readable size on the same course', (t) => {
  const { r, draw } = stage(t);
  for (const screen of screens) {
    Object.assign(r, screen, { initialized: false });
    const s = launch();
    s.bill = { opening: 'cinema', apex: 'rally', finale: 'surgery' };
    delete s.weather;
    for (let i = 0; i < 128; i++) stepGame(s);
    draw(s, 1 / 60);
    const width = r.pony.scale.x * r.zoom * 108;
    assert.ok(
      width >= screen.minimum * 0.76,
      screen.w + ' torso width ' + width,
    );
    assert.ok(r.framing && r.framing.subjectTop >= screen.hudInset - 0.01);
  }
});

void test('coasting into the wind on a short screen still has lift and an unmistakable dive', (t) => {
  const { r, draw } = stage(t);
  Object.assign(r, screens[0]);
  const s = launch();
  delete s.weather;
  s.bill = { opening: 'cinema', apex: 'rally', finale: 'surgery' };
  s.x = 6500;
  const place = (at: number, height: number, vy: number) => {
    s.time = 4 + at;
    s.phaseTime = at;
    s.y = -height;
    s.vy = vy;
    draw(s, 1 / 60);
    assert.equal(s.y, -height);
    assert.ok(Math.abs(r.pony.y - s.y) < 92);
    assert.ok((r.framing?.subjectTop ?? 0) >= r.hudInset - 0.01);
    return r.world.y + r.pony.y * r.zoom;
  };
  const positions: number[] = [];
  for (let i = 0; i < 360; i++) positions.push(place(2.6 + i / 60, 320, -270));
  const span = Math.max(...positions) - Math.min(...positions);
  assert.ok(span >= 13 && span < 29, 'coast ' + span);
  const steps = positions
    .slice(1)
    .map((y, i) => Math.abs(y - (positions[i] ?? y)));
  assert.ok(Math.max(...steps) < 2, 'sudden vertical cut');
  const dive = [320, 290, 245, 200, 156, 118, 82, 60, 35, 15, 5].map(
    (height, i) => place(8.6 + i / 6, height, Math.sqrt((320 - height) * 220)),
  );
  const [high, , , mid, , low] = dive;
  if (high === undefined || mid === undefined || low === undefined)
    assert.fail('Missing descent');
  assert.ok(mid - high > 11 && low - high > 19, 'dive ' + dive);
  for (const [i, y] of dive.entries())
    assert.ok(y >= (dive[i - 1] ?? y) - 1, 'reverse ' + dive);
  assert.ok(Math.abs(r.pony.y - s.y - PONY_BODY_Y) < 1);
});

void test('a flap still tosses the whole rider at the ceiling, with no free lift in the simulation', (t) => {
  const { r, draw } = stage(t);
  const s = launch();
  s.x = 8000;
  s.y = -320;
  s.vy = -250;
  for (const screen of screens) {
    Object.assign(r, screen);
    let stroke = 0;
    for (let i = 0; i < 12; i++) {
      s.phaseTime = 3.2 + i * 0.16;
      s.time = 4 + s.phaseTime;
      s.flapCooldown = s.flapPose = 0;
      r.initialized = false;
      draw(s, 0);
      const before = r.pony.y;
      s.flapCooldown = 0.21;
      s.flapPose = 0.26;
      r.initialized = false;
      draw(s, 0);
      stroke = Math.max(stroke, (before - r.pony.y) * r.zoom);
    }
    assert.ok(stroke > 9, screen.w + ' flap ' + stroke);
    assert.equal(s.y, -320);
    assert.equal(s.vy, -250);
  }
});

void test('a wing spent on the way down never snaps Buttercup towards the floor', (t) => {
  const { r, draw } = stage(t);
  Object.assign(r, screens[1]);
  let toss = 0;
  for (let i = 0; i < 20; i++) {
    const s = launch(['wings']);
    Object.assign(s, {
      x: 4900,
      y: -320,
      vy: 4,
      phaseTime: 4 + i * 0.1,
      time: 8 + i * 0.1,
    });
    r.initialized = false;
    draw(s, 0);
    const before = r.pony.y;
    act(s, 'primary');
    draw(s, 0);
    toss = Math.max(toss, (r.pony.y - before) * r.zoom);
    assert.ok(s.vy < 0);
  }
  assert.ok(toss < 1, 'snapped down ' + toss);
  assert.ok(r.pony.scale.x * r.zoom * 108 >= 0.24 * r.w, 'readable upper lane');
});
