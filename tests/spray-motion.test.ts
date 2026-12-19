import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sprayLaunch,
  sprayPose,
  sprayMaterial,
  type SprayFans,
  type SprayTarget,
} from '../lib/game/effects/motion/spray-motion';
import type { CarnageCue } from '../lib/game/catalogue/escalation';

const cue: CarnageCue = {
  id: 'contact',
  kind: 'impact',
  at: 3,
  x: 3000,
  y: -50,
  seed: 31,
  power: 1.8,
  world: 'farm',
};

void test('spray rotates with velocity and splats exactly at the ballistic floor crossing', () => {
  for (const world of ['farm', 'moon'] as const) {
    for (const height of [-4, -50, -350]) {
      for (let i = 0; i < 32; i++) {
        const c = { ...cue, world, y: height },
          l = sprayLaunch(c, i);
        const before = sprayPose(c, i, l.contact - 0.0001)!;
        const at = sprayPose(c, i, l.contact)!;
        const after = sprayPose(c, i, l.contact + 0.12)!;
        assert.equal(before.landed, false);
        assert.equal(at.landed, true);
        assert.ok(Math.abs(at.y - l.floor) < 1e-8);
        assert.ok(Math.abs(at.x - at.contactX) < 1e-8);
        assert.equal(after.x, at.x);
        assert.equal(after.y, at.y);
        assert.ok(after.squash > 0.999);
        assert.ok(
          Math.abs(
            Math.cos(before.angle + Math.PI / 2) -
              before.vx / Math.hypot(before.vx, before.vy),
          ) < 1e-8,
        );
        assert.equal(sprayPose(c, i, l.contact + 9), null);
      }
    }
  }
  assert.ok(
    sprayLaunch({ ...cue, world: 'moon' }, 2).contact >
      sprayLaunch(cue, 2).contact,
  );
  const l = sprayLaunch(cue, 2),
    apex = -l.vy / l.gravity;
  assert.ok(sprayPose(cue, 2, apex - 0.05)!.vy < 0);
  assert.ok(sprayPose(cue, 2, apex + 0.05)!.vy > 0);
});

void test('magnetic material converges once, retains original eyes and bones, and samples independently of render rate', () => {
  const magnet = { x: 3150, y: -120 };
  const p = sprayPose(cue, 1, 0.94, 733, magnet)!;
  assert.ok(Math.abs(p.x - magnet.x) < 1e-8);
  assert.ok(Math.abs(p.y - magnet.y) < 1e-8);
  assert.equal(p.landed, false);
  assert.equal(sprayPose(cue, 1, 1.2, 733, magnet), null);
  assert.equal(
    sprayPose(cue, 1, 0.4, 733, { x: 9999, y: -10 })!.magnetic,
    false,
  );
  assert.equal(sprayPose(cue, 1, -0.1), null);
  assert.equal(sprayMaterial(0), 'bone');
  assert.equal(sprayMaterial(7), 'eye');
  assert.equal(sprayMaterial(11), 'bone');
  const before = JSON.stringify(cue),
    sample = sprayPose(cue, 8, 0.8);
  for (const fps of [15, 30, 60, 120]) {
    for (let i = 0; i < fps * 2; i++) sprayPose(cue, 8, i / fps);
    assert.deepEqual(sprayPose(cue, 8, 0.8), sample);
  }
  assert.equal(JSON.stringify(cue), before);
});

void test('seeking and moving a magnet resample the pose, including after an edit to the source', () => {
  const source = { ...cue };
  const fans: SprayFans = new Map();
  const sample = (age: number, salt = 0, magnet?: SprayTarget) =>
    sprayPose(source, 8, age, salt, magnet, fans);
  const launch = sample(0.1);
  const mouth = { x: 3045, y: -105 };
  assert.deepEqual(sample(0.8, 0, mouth), sprayPose(source, 8, 0.8, 0, mouth));
  mouth.x += 180;
  assert.deepEqual(sample(0.8, 0, mouth), sprayPose(source, 8, 0.8, 0, mouth));
  assert.deepEqual(sample(0.1), launch);
  assert.notDeepEqual(sample(0.1, 419), launch);
  for (const change of [
    { x: 2901 },
    { y: -400 },
    { power: 0.5 },
    { world: 'moon' },
    { seed: 42 },
  ]) {
    Object.assign(source, change);
    assert.deepEqual(sample(0.1), sprayPose(source, 8, 0.1));
  }
});

void test('contact normals fling the wet fan away from a wall, skid droplets follow the moving hide', () => {
  const load = { grade: 3 as const, nx: 1, ny: 0, speed: 28, slide: 4 };
  const hit = { ...cue, contact: load };
  const skid = { ...load, nx: 0, ny: 1, grade: 1 as const, speed: 3 };
  for (let i = 0; i < 32; i++) {
    const inward = sprayLaunch(hit, i);
    assert.ok(inward.vx < -3, 'do not spray through a wall');
    for (const slide of [23, -25]) {
      const arc = sprayLaunch({ ...cue, contact: { ...skid, slide } }, i);
      assert.equal(
        sprayMaterial(i, { ...cue, contact: { ...skid, slide } }),
        'droplet',
      );
      assert.ok(arc.vx * slide > 0);
      assert.ok(arc.vy < 0 && Math.abs(arc.vy) < Math.abs(arc.vx));
      assert.ok(arc.radius < inward.radius);
    }
  }
});
