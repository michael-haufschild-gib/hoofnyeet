import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  eventSceneTime,
  impactMote,
  pressureWave,
  type MoteMotion,
} from '../lib/game/effects/motion/impact-motion';
import { Container } from 'pixi.js';
import { ImpactLens } from '../lib/game/effects/impact-lens';
import { createGame } from '../lib/game/game-state';
import { withMediumPrecision } from './support/medium-precision';
import { pile } from './support/marker';

const shard: MoteMotion = {
  born: 8,
  x: 50,
  y: -20,
  vx: 200,
  vy: -100,
  gravity: 320,
  angle: 0.3,
  spin: 6,
  life: 0.85,
  size: 14,
  grow: 0,
  opacity: 1,
};

void test('impact motion starts at the recorded contact and preserves its source through arbitrary playback', () => {
  const source = JSON.stringify(shard);
  assert.equal(impactMote(shard, 7.999), null);
  const start = impactMote(shard, 8)!;
  assert.equal(start.x, 50);
  assert.equal(start.y, -20);
  assert.equal(start.alpha, 0);
  const expected = impactMote(shard, 8.5);
  for (const fps of [15, 30, 60, 120]) {
    for (let tick = 0; tick <= fps; tick++) impactMote(shard, 8 + tick / fps);
    assert.deepEqual(impactMote(shard, 8.5), expected);
  }
  assert.equal(
    expected!.y,
    -30,
    'gravity follows a parabola, not the rendering timestep',
  );
  assert.ok(
    expected!.x > 50 && expected!.x < 150,
    'horizontal drag slows the debris',
  );
  assert.equal(impactMote(shard, 8.85), null);
  assert.equal(JSON.stringify(shard), source);
});

void test('pressure wave grows from the contact, loses energy, and ends without a trailing shader', () => {
  const wave = { born: 2, x: 420, y: -30, life: 0.8, radius: 340, power: 1 };
  assert.equal(pressureWave(wave, 1.9), null);
  const early = pressureWave(wave, 2.1)!;
  const late = pressureWave(wave, 2.7)!;
  assert.equal(early.x, 420);
  assert.equal(late.y, -30);
  assert.ok(late.radius > early.radius);
  assert.ok(late.power < early.power);
  assert.equal(pressureWave(wave, 2.8), null);
  assert.equal(
    eventSceneTime({ kind: 'land', x: 0, y: 0, time: 20, sceneTime: 12 }),
    12,
  );
});

function lensStage(t: TestContext) {
  const lens = withMediumPrecision(() => new ImpactLens());
  const world = new Container();
  t.after(() => {
    lens.dispose();
    world.destroy();
  });
  return {
    lens,
    world,
    s: createGame(),
    u: lens.filter.resources.lens.uniforms,
  };
}

void test('an invisible lens leaves the camera alone, then catches the same moving ring', (t) => {
  const { lens, world, s, u } = lensStage(t);
  world.position.set(72, 48);
  world.scale.set(2);
  const map = t.mock.method(world, 'toGlobal');
  const wipe = t.mock.method(u.uWave0 as Float32Array, 'fill');
  const update = (time: number, reduced = false, density = 1) => {
    lens.update(time, s, world, reduced, density);
    return lens.filter.enabled;
  };
  for (const time of [0, 0.25, 1]) assert.equal(update(time), false);
  assert.equal(
    wipe.mock.callCount(),
    0,
    'a silent frame leaves the rings alone',
  );
  lens.event({ kind: 'bounce', x: 18, y: -3 }, 2);
  assert.equal(update(2.1, true), false);
  assert.equal(update(2.2, false, 0.66), false);
  assert.equal(map.mock.callCount(), 0);
  assert.equal(update(2.3), true);
  assert.equal(map.mock.callCount(), 1);
  const ring = Array.from(u.uWave0 as Float32Array);
  assert.deepEqual(ring.slice(0, 2), [108, 42]);
  assert.equal(update(2.4, true), false);
  assert.equal(update(2.3), true);
  assert.deepEqual(Array.from(u.uWave0 as Float32Array), ring);
  assert.equal(update(2.9), false);
  assert.equal(update(3), false);
  assert.equal(map.mock.callCount(), 2);
});

void test('a black hole keeps its negative tail while empty pressure slots stay silent', (t) => {
  const { lens, world, s, u } = lensStage(t);
  s.wreck = pile();
  s.wreck.abilityReady = false;
  s.ability = 'blackhole';
  lens.event({ kind: 'bounce', x: 18, y: -3 }, 0);
  for (const age of [0.5, 1.15, 1.36]) {
    s.wreck.abilityAge = age;
    lens.update(age, s, world, false, 1);
    assert.equal(lens.filter.enabled, age < 1.3);
    assert.equal(Math.sign(u.uVortex[3]), age < 1 ? 1 : age < 1.3 ? -1 : 0);
    assert.equal(u.uWave0[3] > 0, age < 0.78);
    assert.deepEqual(Array.from(u.uWave1), [0, 0, 0, 0]);
  }
  lens.reset();
  assert.deepEqual(Array.from(u.uWave0), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(u.uVortex), [0, 0, 0, 0]);
});
