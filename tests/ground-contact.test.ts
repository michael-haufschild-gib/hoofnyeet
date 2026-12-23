import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier2d-compat';
import measurements from '../lib/game/art-metrics.json';
import { initPhysics } from '../lib/game/crash';
import {
  artFoot,
  artGeometry,
  collisionOutline,
  fitArt,
  GROUND_Y,
} from '../lib/game/art/geometry';

void test('every painted hull keeps its exact ground contact across tilts and unusual scales', () => {
  for (const [part, art] of Object.entries(measurements)) {
    const hull: number[][] = [];
    const pixel = [0, 0];
    art.steps.forEach((amount, i) => {
      const axis = i % 2;
      pixel[axis] = (pixel[axis] ?? 0) + amount;
      if (axis)
        hull.push(
          pixel.map((p, j) => +(p / (j ? art.height : art.width)).toFixed(5)),
        );
    });
    assert.ok(hull.length >= 3, part);
    assert.deepEqual(artGeometry(part).hull, hull, part);
    assert.equal(artGeometry(part), artGeometry(part));
    for (const [w, h, angle, anchor] of [
      [art.width, art.height, 0, 0.5],
      [76.3, 110.01, -2.1, 0.125],
      [112.5, 90.7, Math.PI / 2, 0.5],
      [-25.4, 46.9, 100.23, 1.13],
      [0, -0, -0, 0],
      [32, 64, NaN, 0.5],
      [Infinity, 0, 0, 0],
    ] as const) {
      const expected = Math.max(
        ...hull.map(
          ([u = NaN, v = NaN]) =>
            Math.sin(angle) * (u - 0.5) * w +
            Math.cos(angle) * (v - anchor) * h,
        ),
      );
      assert.equal(artFoot(part, w, h, angle, anchor), expected, part);
    }
  }
  assert.equal(artFoot('missing', 10, 20), artFoot('crate', 10, 20));
});

void test('illustrated props settle on the visible floor at varied orientations without an invisible gap', async () => {
  await initPhysics();
  const world = new RAPIER.World({ x: 0, y: 11 });
  world.timestep = 1 / 120;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(500, 0.35).setTranslation(
      0,
      GROUND_Y / 40 + 0.35,
    ),
  );
  const objects = [];
  for (const part of [
    'baler',
    'piano',
    'crate',
    'hay',
    'barrel',
    'skeletal-torso',
    'offended-head',
    'helmet',
    'straightLeg',
    'sheep',
    'cheese',
  ]) {
    for (const angle of [0, 0.6, 2.1]) {
      const size = fitArt(part, 85, 100);
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(objects.length * 6 - 95, -5)
          .setRotation(angle)
          .setLinearDamping(1)
          .setAngularDamping(1),
      );
      world.createCollider(
        RAPIER.ColliderDesc.convexHull(
          collisionOutline(part, size.w, size.h, 40),
        )!
          .setRestitution(0)
          .setFriction(0.7),
        body,
      );
      objects.push({ part, body, ...size });
    }
  }
  for (let i = 0; i < 1000; i++) world.step();
  for (const { part, body, w, h } of objects) {
    const visibleFoot =
      body.translation().y * 40 + artFoot(part, w, h, body.rotation());
    assert.ok(
      Math.abs(visibleFoot - GROUND_Y) < 0.7,
      `${part}: visible contact at ${visibleFoot.toFixed(3)}`,
    );
  }
  world.free();
});
