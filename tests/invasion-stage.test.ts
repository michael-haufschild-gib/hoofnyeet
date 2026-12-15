import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, type GenerateTextureOptions, type MeshGeometry } from 'pixi.js';
import type { Playbill } from '../lib/game/acts/casting';
import { theatre } from './renderer-theatre';

// The entire circular glow must fit, leaving the four empty corners
// unshaded. Each edge's perpendicular distance is at least half a unit.
function assertPortal(geometry: MeshGeometry) {
  const vertices = geometry.positions.length / 2;
  let area = 0;
  for (let i = 0; i < vertices; i++) {
    const next = (i + 1) % vertices;
    const x = geometry.positions[2 * i] ?? NaN;
    const y = geometry.positions[2 * i + 1] ?? NaN;
    const u = geometry.positions[2 * next] ?? NaN;
    const v = geometry.positions[2 * next + 1] ?? NaN;
    const cross = x * v - y * u;
    assert.ok(cross / Math.hypot(u - x, v - y) >= 0.49999);
    area += cross / 2;
  }
  assert.ok(area < 0.84);
  assert.ok(geometry.indexBuffer.data instanceof Uint16Array);
}

void test('a saucer opener shares the sheet, but only the invasion books a planet and retries its failed warmup', async (t) => {
  const { r, restore, files } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const book = (finale: Playbill['finale']) =>
    r.prepareLevel('farm', 'buttercup', undefined, 'spring', undefined, {
      opening: 'saucer',
      apex: 'shoal',
      finale,
    });
  const guest = () => r.cast.invasion;
  await book('carriage');
  const kit = r.textures.saturn;
  if (!kit) assert.fail('The saucer opener did not preload Saturn');
  assert.equal(guest(), undefined);
  const gpu = r.app.renderer;
  const print = gpu.generateTexture.bind(gpu);
  const warmed: Mesh[] = [];
  const bill = {
    opening: 'saucer',
    apex: 'shoal',
    finale: 'invasion',
  } as const;
  t.mock.method(gpu, 'generateTexture', (opts: GenerateTextureOptions) => {
    const target = opts.target;
    if (target instanceof Mesh && target.shader?.resources.orbit) {
      warmed.push(target);
      if (warmed.length === 1) throw new Error('Cold planet');
    }
    return print(opts);
  });
  await assert.rejects(book('invasion'), /Cold planet/);
  const act = guest();
  assert.ok(act && !act.view.visible);
  const planet = act.view.getChildByLabel('saturn');
  assert.ok(planet instanceof Mesh && planet.shader);
  const geometry: MeshGeometry = planet.geometry;
  assertPortal(geometry);
  const buffers = geometry.buffers.slice();
  const wardrobe = r.scene.children.slice();
  await book('invasion');
  await book('invasion');
  assert.equal(warmed.length, 2);
  assert.deepEqual(r.scene.children, wardrobe);
  act.firstPaint({ ...bill, finale: 'carriage' });
  assert.deepEqual(r.scene.children, wardrobe);
  act.firstPaint(bill);
  const proof = r.scene.children[0];
  assert.ok(proof instanceof Mesh);
  assert.equal(proof.shader, planet.shader);
  assert.ok(proof.x + proof.scale.x < 0 && proof.y + proof.scale.y < 0);
  restore();
  assert.equal(proof.destroyed, true);
  await book('invasion');
  assert.equal(warmed.length, 3);
  act.firstPaint(bill);
  const repeat = r.scene.children[0];
  assert.ok(repeat instanceof Mesh);
  act.firstPaint(bill);
  assert.equal(repeat.destroyed, true);
  assert.ok(warmed.every((probe) => probe.destroyed));
  assert.equal(guest(), act);
  assert.deepEqual(r.scene.children, wardrobe);
  assert.equal(planet.shader.resources.uPlanet, kit.source);
  assert.ok(!kit.destroyed);
  act.view.visible = true;
  r.reset();
  assert.ok(!act.view.visible);
  r.dispose();
  assert.equal(act.view.destroyed, true);
  assert.ok(buffers.length && buffers.every((buffer) => buffer.destroyed));
  assert.equal(files.releases.closed, files.releases.read);
});
