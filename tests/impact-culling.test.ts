import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Sprite, Texture, TextureSource } from 'pixi.js';
import { impactStage } from './support/impact-stage';

void test('impact rays fill the clipped camera rectangle without drawing a white input layer', (t) => {
  const { world, fx, hit, draw } = impactStage(t);
  world.scale.set(0.625);
  world.position.set(-20.25, 14.1);
  hit('crunch', 2, 'explosion', 100, 334);
  draw(2.2);
  const rays = fx.backdrop.children.find(
    (node) => node.visible && (node instanceof Sprite || node instanceof Mesh),
  );
  if (!(rays instanceof Mesh))
    assert.fail('Expected a single shader mesh for the flash');
  assert.ok(!rays.filters?.length);
  const portal = fx.container.children.find(
    (node) => node.label === 'ability-vortex',
  );
  if (!(portal instanceof Mesh))
    assert.fail('Expected a single shader mesh for the vortex');
  assert.equal(rays.geometry, portal.geometry);
  assert.ok(!portal.filters?.length);
  const pose = (x: number, y: number) => {
    world.position.set(x, y);
    draw(2.2);
    const bounds = rays.getBounds();
    return [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].map(Math.round);
  };
  assert.deepEqual(pose(-20.25, 14.1), [0, 94, 158, 326]);
  assert.deepEqual(pose(309.75, 514.1), [256, 594, 390, 728]);
  pose(700, 40);
  assert.equal(rays.renderable, false);
  assert.deepEqual(pose(-20.25, 14.1), [0, 94, 158, 326]);
  assert.equal(rays.renderable, true);
  draw(2.2, true);
  assert.equal(rays.visible, false);
});

function shrapnel(t: TestContext) {
  const stage = impactStage(t);
  const { fx, hit, game } = stage;
  game.phase = 'landing';
  const props = () => fx.container.children.flatMap((c) => c.children);
  const before = new Set(props());
  hit('crunch', 3, 'boneclatter', 575, -130);
  const debris = props().filter(
    (c): c is Sprite => c instanceof Sprite && !before.has(c),
  );
  assert.equal(debris.length, 42);
  return { ...stage, debris };
}

void test('a camera cut parks debris until a paused seek brings back the exact pose', (t) => {
  const { fx, game, world, draw, debris } = shrapnel(t);
  const poses = () =>
    debris
      .filter((p) => p.visible)
      .map((p) => [p.x, p.y, p.rotation, p.width, p.height, p.alpha]);
  world.position.set(-380, 430);
  draw(3.17);
  const live = poses();
  assert.equal(live.length, debris.length);
  game.paused = true;
  game.phase = 'replay';
  world.x = -1100;
  draw(3.17);
  assert.equal(poses().length, 0);
  draw(3.36);
  assert.ok(debris.every((p) => !p.destroyed));
  // A restored texture can have new source dimensions while off camera.
  const shard = debris[9];
  if (!shard) assert.fail('Missing debris');
  const replacement = new Texture({
    source: new TextureSource({ width: 32, height: 8 }),
  });
  t.after(() => replacement.destroy(true));
  shard.texture = replacement;
  world.x = -380;
  draw(2.96);
  assert.equal(poses().length, 0);
  draw(3.17);
  assert.deepEqual(poses(), live);
  world.y = -900;
  draw(3.17);
  assert.equal(poses().length, 0);
  fx.update(3.17, game, false, world);
  assert.deepEqual(poses(), live, 'without a viewport paint every living mote');
  draw(4.1);
  assert.ok(debris.every((p) => p.destroyed));
});

void test('shaking a cropped camera keeps the last corner of a spinning shard', (t) => {
  const { world, shot, draw, debris } = shrapnel(t);
  for (const [w, h, zoom] of [
    [320, 692, 0.55],
    [812, 310, 1.52],
  ] as const) {
    Object.assign(shot, { w, h });
    world.scale.set(zoom);
    world.position.set(w / 2 - 575 * zoom, h / 2 + 130 * zoom);
    draw(3.13);
    const shard = debris[9];
    if (!shard || !shard.visible) assert.fail('Missing flying shard');
    const radius = shard.getBounds().width * 0.5;
    const cx = shard.x * zoom,
      cy = shard.y * zoom;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = w / 2 - cx + dx * (w / 2 + radius - 0.25);
      const y = h / 2 - cy + dy * (h / 2 + radius - 0.25);
      world.position.set(x + dx * 10, y + dy * 10);
      draw(3.13);
      assert.equal(shard.visible, false);
      world.position.set(x, y);
      draw(3.13);
      assert.equal(shard.visible, true);
    }
  }
});
