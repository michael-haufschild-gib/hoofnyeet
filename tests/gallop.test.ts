import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { WORLDS, type WorldId } from '../lib/game/content';
import { KITS, isKitWorld } from '../lib/game/catalogue/kits';
import {
  Application,
  Container,
  DOMAdapter,
  Graphics,
  Sprite,
  Texture,
  TextureSource,
} from 'pixi.js';
import {
  LEG_HIPS,
  LEG_SIZE,
  artGeometry,
  hoofSupport,
} from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import {
  act,
  createGame,
  PHYSICS,
  stepGame,
  TRACK,
} from '../lib/game/simulation';
import { ImpactEffects } from '../lib/game/effects/impact-effects';
import { GallopEffects } from '../lib/game/effects/gallop/gallop';
import { recordPerkEvent } from '../lib/game/effects/motion/perk-motion';

const cast = {
  farm: 'panicEgg',
  candy: 'frosty',
  carnival: 'beachBall',
  office: 'stamp',
  moon: 'wedge',
  afterlife: 'soap',
} as const;

function luggage(id: WorldId) {
  return isKitWorld(id) ? KITS[id].cargo : cast[id];
}

function rig(t: TestContext) {
  const atlas = Object.fromEntries(
    WORLDS.map(({ id }) => [
      luggage(id),
      new Texture({ source: new TextureSource({ width: 160, height: 160 }) }),
    ]),
  );
  const fx = new GallopEffects(atlas);
  const world = new Container();
  world.addChild(fx);
  const state = createGame();
  state.phase = 'runup';
  state.x = TRACK.start + 200;
  state.time = 4;
  function draw(
    time = state.time,
    reduced = false,
    density = 1,
    gentle = false,
  ) {
    const p = ponyPose(state, time);
    hoofSupport(p.legs, p.xScale, p.yScale, p.bodyAngle, fx);
    fx.draw(state, time, world, reduced, density, gentle);
  }
  function fire(jump = false) {
    act(state, jump ? 'secondary' : 'primary');
    const e = state.events.pop();
    if (!e) assert.fail('Run input did not fire');
    const event = recordPerkEvent(e, state);
    fx.kick(event.x, event.sceneTime ?? state.time);
  }
  function part(name: string) {
    const p = fx.getChildByLabel(name, true);
    if (!p) assert.fail('Expected painted part ' + name);
    return p;
  }
  t.after(() => {
    world.destroy({ children: true });
    for (const p of Object.values(atlas)) p.destroy(true);
  });
  return { fx, state, world, draw, fire, part, atlas };
}

void test('the kick flash follows the deepest painted point, including changes between front and rear soles', (t) => {
  const { fx, state, draw, part } = rig(t);
  const feet = new Set<number>();
  for (let i = 0; i < 72; i++) {
    state.x = TRACK.start + i * 4;
    draw();
    const pose = ponyPose(state, state.time);
    const support = hoofSupport(pose.legs, 1, 1, pose.bodyAngle);
    let lowest = -Infinity,
      contact = 0;
    for (const [index, hip] of LEG_HIPS.entries()) {
      const leg = pose.legs[index];
      if (leg === undefined) assert.fail('Missing posed leg');
      const rotation = leg + pose.bodyAngle;
      const hipY =
        hip.x * Math.sin(pose.bodyAngle) + hip.y * Math.cos(pose.bodyAngle);
      const hipX =
        hip.x * Math.cos(pose.bodyAngle) - hip.y * Math.sin(pose.bodyAngle);
      for (const [u, v] of artGeometry('straightLeg').hull) {
        if (u === undefined || v === undefined)
          assert.fail('Broken leg outline');
        const dx = (u - 0.5) * LEG_SIZE.width,
          dy = (v - LEG_SIZE.anchorY) * LEG_SIZE.height;
        const y = hipY + dx * Math.sin(rotation) + dy * Math.cos(rotation);
        if (y <= lowest) continue;
        lowest = y;
        contact = hipX + dx * Math.cos(rotation) - dy * Math.sin(rotation);
      }
    }
    assert.ok(Math.abs(lowest - support) < 1e-7);
    assert.ok(Math.abs(fx.soleX - contact) < 1e-7);
    assert.equal(part('hoof-spark').x, fx.soleX);
    feet.add(Math.sign(fx.soleX));
  }
  assert.deepEqual(
    [...feet].sort((a, b) => a - b),
    [-1, 1],
  );
});

void test('a capped-speed tap gives immediate feedback, still visible after two slow frames, and the second tap lands separately', (t) => {
  const { state, draw, fire, part } = rig(t);
  state.speed = PHYSICS.maxSpeed;
  draw();
  const strike = part('hoof-spark');
  const quiet = strike.scale.x;
  fire();
  draw();
  assert.ok(strike.scale.x > quiet * 1.2);
  const pulse = part('heel-pop');
  const start = pulse.x;
  assert.ok(pulse.visible && pulse.alpha > 0.4);
  stepGame(state, 2 / 15);
  draw();
  assert.ok(pulse.visible && pulse.x < start - 8 && pulse.alpha > 0.15);
  fire();
  draw();
  const echo = part('heel-echo');
  assert.ok(echo.visible && echo.x < pulse.x - 8);
  draw(state.time + 0.4);
  assert.equal(pulse.visible, false);
  assert.equal(echo.visible, false);
});

void test('at speed the local cargo runs on track and both chips tumble behind Buttercup without repainting', (t) => {
  const { state, draw, part, atlas } = rig(t);
  const colors = new Set<number>();
  const flakes = new Set<number>();
  for (const { id } of WORLDS) {
    state.world = id;
    const cargo = luggage(id);
    state.speed = PHYSICS.minSpeed;
    draw();
    const runner = part('runaway-cargo');
    assert.equal(runner.visible, false);
    state.speed = PHYSICS.maxSpeed;
    draw();
    const body = part('cargo-body');
    assert.ok(body instanceof Sprite);
    assert.equal(body.texture, atlas[cargo]);
    const paint = part('road-dust');
    assert.ok(paint instanceof Graphics);
    colors.add(paint.tint);
    assert.ok(runner.visible && runner.getBounds().maxY <= 3);
    const shoe = part('near-trainer');
    const x = shoe.x;
    const chips = part('road-flecks').children;
    assert.equal(chips.length, 2);
    const travels = chips.map((chip) => {
      if (!(chip instanceof Graphics)) assert.fail('Missing road chip');
      const paint = chip.context.instructions[0];
      if (!paint || paint.action !== 'fill') assert.fail('Unpainted chip');
      if (isKitWorld(id)) flakes.add(paint.data.style.color);
      return { chip, paint, angle: chip.rotation };
    });
    state.x += 28;
    draw();
    assert.ok(Math.abs(x - shoe.x) > 1);
    for (const { chip, paint, angle } of travels) {
      assert.ok(chip.x < -40 && chip.rotation !== angle);
      assert.equal(chip.context.instructions[0], paint);
    }
  }
  assert.equal(colors.size, WORLDS.length);
  assert.equal(flakes.size, Object.keys(KITS).length);
});

void test('the trail clears the jump lane, arrow and face under narrow and wide framing at fifteen hertz', (t) => {
  const { state, world, fx, draw, fire, part } = rig(t);
  for (const [zoom, room] of [
    [0.42, 151],
    [0.8, 151],
    [1.3, 98],
    [1.5, 290],
  ] as const) {
    world.scale.set(zoom);
    state.speed = PHYSICS.maxSpeed;
    state.x = 330;
    for (let i = 0; i < 30; i++) {
      if (i % 2 === 0) fire();
      stepGame(state, 1 / 15);
      world.x = (room - state.x) * zoom;
      draw();
      for (const p of fx.children) {
        if (!p.visible) continue;
        const box = p.getBounds();
        assert.ok(
          box.maxY < 4 * zoom,
          p.label + ' crosses lane at ' + box.maxY,
        );
        assert.ok(box.minY > -128 * zoom, p.label + ' above arrow');
        assert.ok(
          box.maxX < room * zoom || box.minY > -35 * zoom,
          p.label + ' covers face',
        );
      }
      const runner = part('runaway-cargo');
      assert.ok(runner.visible && runner.getBounds().maxX > 20 * zoom);
    }
  }
});

void test('reduced motion keeps a small grounded input response while budget and gentle settings thin separate layers', (t) => {
  const { draw, fire, state, part } = rig(t);
  state.speed = PHYSICS.maxSpeed;
  fire();
  stepGame(state, 0.1);
  fire();
  draw();
  assert.equal(part('heel-echo').visible, true);
  const mark = part('hoof-spark');
  const hot = mark.tint;
  const wide = mark.scale.x;
  draw(state.time, false, 0.35, true);
  assert.notEqual(mark.tint, hot);
  assert.equal(part('heel-echo').visible, false);
  assert.equal(part('road-flecks').visible, false);
  assert.equal(mark.visible, true);
  assert.equal(part('heel-pop').visible, true);
  draw(state.time, true);
  assert.ok(mark.visible && mark.scale.x < wide * 0.65);
  for (const name of ['dust-wake', 'runaway-cargo', 'speed-slashes'])
    assert.equal(part(name).visible, false);
  const x = mark.x;
  draw(state.time + 3, true);
  assert.equal(mark.x, x);
});

void test('a jump leaves one short ground burst at takeoff and no run effects leak into flight or old incidents', (t) => {
  const { fx, state, fire, draw } = rig(t);
  state.speed = PHYSICS.maxSpeed;
  const origin = state.x;
  fire(true);
  stepGame(state, 0.1);
  draw();
  assert.ok(fx.visible && Math.abs(fx.x - origin) < 0.01);
  const box = fx.getBounds();
  assert.ok(box.maxY < 4 && box.minY > -123);
  stepGame(state, 0.21);
  draw();
  assert.equal(fx.visible, false);
  for (const phase of [
    'countdown',
    'compression',
    'flight',
    'landing',
    'results',
    'replay',
    'title',
  ] as const) {
    state.phase = phase;
    state.contentVersion = 5;
    draw();
    assert.equal(fx.visible, false);
  }
});

void test('repainting a paused frame or rewinding a tap never advances poses or leaves stale pooled effects', (t) => {
  const { fx, state, draw, fire, part, atlas } = rig(t);
  fire();
  const stamp = state.time;
  draw(stamp + 0.08);
  const p = part('heel-pop');
  assert.ok(p instanceof Graphics);
  const ink = p.context.instructions[0];
  const first = [p.x, p.y, p.rotation, p.scale.x, p.alpha];
  const count = fx.children.length;
  for (let i = 0; i < 120; i++) draw(stamp + i / 15);
  draw(stamp + 0.08);
  assert.deepEqual([p.x, p.y, p.rotation, p.scale.x, p.alpha], first);
  assert.equal(p.context.instructions[0], ink);
  assert.equal(fx.children.length, count);
  draw(stamp - 0.002);
  assert.equal(p.visible, false);
  fx.reset();
  draw(stamp + 0.05);
  assert.equal(p.visible, false);
  fx.destroy({ children: true });
  assert.equal(p.destroyed, true);
  assert.ok(Object.values(atlas).every((texture) => !texture.destroyed));
});

void test('the live effect owner routes run inputs behind the rig on the recorded scene clock and resets cleanly', (t) => {
  // No GPU is available here. Keep the real owner, filters and effect timeline.
  const original = DOMAdapter.get();
  t.after(() => DOMAdapter.set(original));
  DOMAdapter.set({
    ...original,
    createCanvas: () => ({
      getContext: () => null,
      dispatchEvent: () => true,
      width: 16,
      height: 16,
    }),
  });
  const app = new Application();
  Object.assign(app, {
    renderer: {
      generateTexture: () =>
        new Texture({ source: new TextureSource({ width: 32, height: 32 }) }),
    },
  });
  const owner = new ImpactEffects(app.renderer, {});
  const world = app.stage;
  world.addChild(owner.backdrop, owner.container);
  t.after(() => world.destroy({ children: true }));
  const s = createGame();
  s.phase = 'runup';
  s.time = 5;
  s.x = 239;
  act(s, 'primary');
  const tap = s.events.pop();
  if (!tap) assert.fail('Expected a real tap from the simulation');
  owner.event({ ...recordPerkEvent(tap, s), time: 75 }, false, false);
  owner.update(s.time + 0.1, s, false, world);
  const flash = owner.gallop.getChildByLabel('heel-pop', true);
  if (!flash) assert.fail('Missing tap trail');
  assert.equal(owner.gallop.parent, owner.backdrop);
  assert.ok(flash.visible && flash.alpha > 0.5);
  assert.equal(owner.shakeAt(s.time + 0.1), 0);
  assert.equal(owner.lens.filter.enabled, false);
  owner.reset();
  owner.update(s.time + 0.1, s, false, world);
  assert.equal(flash.visible, false);
  owner.dispose();
  assert.equal(owner.gallop.destroyed, true);
});
