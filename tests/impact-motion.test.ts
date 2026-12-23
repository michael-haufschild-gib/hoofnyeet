import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  eventSceneTime,
  impactMote,
  type MoteMotion,
} from '../lib/game/effects/motion/impact-motion';
import { Container } from 'pixi.js';
import { AbilityLens } from '../lib/game/effects/ability-lens';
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

void test('a replayed event starts its effects at the scene time of the contact', () => {
  assert.equal(
    eventSceneTime({ kind: 'land', x: 0, y: 0, time: 20, sceneTime: 12 }),
    12,
  );
});

function lensStage(t: TestContext) {
  const lens = withMediumPrecision(() => new AbilityLens());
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

void test('only a black hole or a ghost bends the picture, around the pony and against the twist at its end', (t) => {
  const { lens, world, s, u } = lensStage(t);
  world.position.set(72, 48);
  world.scale.set(2);
  const bent = (age: number, reduced = false, density = 1) => {
    if (s.wreck) s.wreck.abilityAge = age;
    lens.update(age, s, world, reduced, density);
    return lens.filter.enabled;
  };
  assert.equal(bent(0.5), false, 'nothing to bend before the crash');
  s.wreck = { ...pile(), abilityReady: false, focusX: 18, focusY: -3 };
  s.ability = 'spring';
  assert.equal(bent(0.5), false);
  s.ability = 'blackhole';
  for (const age of [0.5, 1.15]) {
    assert.equal(bent(age), true);
    assert.deepEqual(Array.from(u.uVortex).slice(0, 3), [108, 42, 420]);
    assert.equal(Math.sign(u.uVortex[3]), age < 1 ? 1 : -1);
  }
  assert.equal(bent(0.5, true), false, 'reduced motion');
  assert.equal(bent(0.5, false, 0.66), false, 'no budget for a second pass');
  assert.equal(bent(1.36), false);
});
