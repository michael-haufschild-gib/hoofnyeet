import assert from 'node:assert/strict';
import test from 'node:test';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { SkeletonPose } from '../lib/game/art/spine/skeleton';
import { Texture } from 'pixi.js';
import { cutaways } from '../lib/game/crash/injury/atlas';
import type { TumblePose } from '../lib/game/crash/injury/coat';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { anatomyRig } from '../lib/game/art/anatomy/rig';
import { divideFlank } from '../lib/game/art/anatomy/mesh';
import { contort } from '../lib/game/renderer/anatomy/perform';
import { meetFloor } from '../lib/game/renderer/anatomy/placement';
import { Sinews } from '../lib/game/renderer/anatomy/sinews';
import { launchSlice } from '../lib/game/crash/injury/loose-slice';
import type { LooseSlice } from '../lib/game/crash/injury/coat';
import { castOff } from '../lib/game/renderer/anatomy/cast-off';

const rig = anatomyRig();

void test('every cut covers exactly its drawing with consistent winding and stays inside the mobile mesh batch', () => {
  assert.equal(cutaways.length, 18);
  const shapes = new Set<string>();
  for (const cut of cutaways) {
    const { uvs, triangles } = divideFlank(cut);
    shapes.add(uvs.join(','));
    assert.ok(uvs.length / 2 < 100, cut);
    assert.ok(
      uvs.every((n) => n >= 0 && n <= 1),
      cut,
    );
    let area = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const [a = 0, b = 0, c = 0] = triangles.slice(i, i + 3).map((n) => 2 * n);
      const dx = (n: number) => (uvs[n] ?? NaN) - (uvs[a] ?? NaN);
      const dy = (n: number) => (uvs[n + 1] ?? NaN) - (uvs[a + 1] ?? NaN);
      const size = (dx(c) * dy(b) - dy(c) * dx(b)) * 0.5;
      assert.ok(size > 1e-6, cut + ' triangle ' + i / 3);
      area += size;
    }
    assert.ok(Math.abs(1 - area) < 1e-6, cut + ' area ' + area);
  }
  assert.ok(shapes.size >= 16);
});

const body = { x: 30, y: -18, scale: 1.3, angle: 1.7, pressure: 0.52 };
const blow = { at: 2.41, power: 21, nx: -0.8, ny: 0.6 };
function state(id: (typeof cutaways)[number]): TumblePose {
  return {
    bones: { ribs: 2, limbs: [1, 3, 4, 5, 6] },
    x: 0,
    y: -33,
    angle: 0,
    spin: 17,
    hinges: [0.31, 0.19, -0.71, -1.19, 1.49],
    tear: {
      level: 3,
      kind: 0,
      at: blow.at,
      leg: 3,
      opened: 0.11,
      emerged: 0.77,
      bites: 3,
      cut: { ...blow, id, at: 1.6 },
      jolt: { ...blow, id },
    },
  };
}

function render(
  t: TumblePose,
  time: number,
  patch: BoundSkin,
  pose: SkeletonPose,
) {
  const w: Pick<CrashFrame, 'time' | 'velocityX' | 'velocityY' | 'bodies'> = {
    time,
    velocityX: 735,
    velocityY: -532,
    bodies: [],
  };
  const m = contort(pose, w as CrashFrame, t, body, false);
  patch.deform();
  const g = patch.geometry;
  const p = g.positions;
  meetFloor(p, 115, 80, body, m.air);
  const y1 = 115 * Math.sin(body.angle),
    y2 = 80 * Math.cos(body.angle);
  for (let i = 0; i < p.length; i += 2) {
    const y =
      body.y + body.scale * ((p[i] ?? NaN) * y1 + (p[i + 1] ?? NaN) * y2);
    assert.ok(y < 0.0001, 'floor at ' + y);
  }
  return m;
}

void test('the same physical recoil can be scrubbed backwards through all eighteen split meshes and stretched tendons', () => {
  const pose = new SkeletonPose(rig);
  const sinew = new Sinews();
  try {
    for (const id of cutaways) {
      const t = state(id);
      const patch = new BoundSkin(
        'sample',
        Texture.EMPTY,
        pose,
        divideFlank(id),
      );
      patch.scale.set(115, 80);
      try {
        const close = render(t, 2.56, patch, pose);
        assert.ok(close.shock > 0.9);
        const aim = patch.geometry.positions.slice();
        sinew.fit(id, patch, Texture.EMPTY, close);
        assert.ok(sinew.geometry.positions.every(Number.isFinite));
        render(t, 4.5, patch, pose);
        assert.notDeepEqual(patch.geometry.positions, aim);
        render(t, 2.56, patch, pose);
        assert.deepEqual(patch.geometry.positions, aim);
      } finally {
        patch.destroy();
      }
    }
  } finally {
    sinew.destroy();
  }
});

function pull(shot: LooseSlice, t: TumblePose, pose: SkeletonPose) {
  const patch = new BoundSkin(
    'portion',
    Texture.EMPTY,
    pose,
    divideFlank(shot.id),
  );
  patch.scale.set(115, 80);
  const sample = (age: number, reduced = false) => {
    const now = shot.at + age;
    render(t, now, patch, pose);
    const points = patch.geometry.positions;
    const before = points.slice();
    const range = castOff(patch, body, shot, now, reduced);
    if (!range) assert.fail('No moving patch for ' + shot.id);
    const torn = (n: number) => range.points.has(n * 2);
    const triangles = patch.geometry.indexBuffer.data;
    for (let i = 0; i < triangles.length; i += 3) {
      const moved = torn(triangles[i] ?? -1);
      assert.equal(torn(triangles[i + 1] ?? -1), moved, 'stretched a triangle');
      assert.equal(torn(triangles[i + 2] ?? -1), moved, 'stretched a triangle');
    }
    const select = (data: Float32Array, lost: boolean) =>
      data.filter((_, i) => torn(Math.floor(i / 2)) === lost);
    assert.deepEqual(select(points, false), select(before, false));
    const piece = select(points, true);
    assert.ok(piece.length > 0 && piece.length < points.length * 0.4);
    for (let i = 0; i < piece.length; i += 2) {
      const u = (piece[i] ?? NaN) * 115,
        v = (piece[i + 1] ?? NaN) * 80;
      const y =
        body.y +
        body.scale * (u * Math.sin(body.angle) + v * Math.cos(body.angle));
      assert.ok(y < 0.001, shot.id + ' crossed the road surface');
    }
    return { piece, before: select(before, true), grip: range.strength };
  };
  try {
    const lift = sample(0);
    assert.deepEqual(lift.piece, lift.before);
    assert.equal(lift.grip, 1);
    assert.ok(sample(0.2).grip < 1);
    const flight = sample(0.55);
    assert.notDeepEqual(flight.piece, flight.before);
    assert.equal(flight.grip, 0);
    const gone = sample(2);
    assert.ok(gone.piece.every((v) => v === 0));
    assert.deepEqual(sample(0.55), flight);
    assert.deepEqual(sample(0.55, true).piece, gone.piece);
    assert.deepEqual(sample(0), lift);
  } finally {
    patch.destroy();
  }
}
void test('both sides of the eight detachable cuts leave a permanent gap without stretching neighbouring triangles', () => {
  const pose = new SkeletonPose(rig);
  let count = 0;
  for (const id of cutaways) {
    const t = state(id);
    for (const side of [-1, 1]) {
      const launch = {
        ...body,
        angle: 0,
        vx: 525,
        vy: -170,
        gravity: 840,
        spin: 5,
      };
      const r = { ...t.tear, jolt: { ...blow, id, nx: side, ny: 0, at: 4.7 } };
      assert.equal(launchSlice({ ...r, bites: 2 }, launch), undefined);
      assert.equal(launchSlice({ ...r, hoof: 4.48 }, launch), undefined);
      assert.equal(
        launchSlice({ ...r, escape: { kind: 1, at: 3.9 } }, launch),
        undefined,
      );
      assert.equal(launchSlice({ ...r, severed: 4.7 }, launch), undefined);
      const shot = launchSlice(r, launch);
      if (!shot) continue;
      pull(shot, { ...t, tear: r }, pose);
      count++;
    }
  }
  assert.equal(count, 16);
});
