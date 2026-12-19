import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Texture } from 'pixi.js';
import { stage } from './support/marker';
import { buckle, strain } from '../lib/game/renderer/wreck/strain';
import type { ContactLoad, CarnageCue } from '../lib/game/catalogue/escalation';

function squash(grade: ContactLoad['grade'] = 3, nx = 0, ny = 1, slide = 12) {
  const pile = stage();
  const { w, s, sprite, paint } = pile;
  s.contentVersion = 10;
  const cue: CarnageCue = {
    at: 5,
    id: 'thud',
    kind: 'impact',
    power: grade * 0.7,
    world: 'farm',
    x: 100 + nx * 47,
    y: -50 + ny * 50,
    seed: 1345,
    bodyId: 0,
    contact: { grade, nx, ny, speed: 10 * grade, slide },
  };
  w.carnage = { cues: [cue], attachments: [] };
  const at = (t: number, id = 0) => {
    w.time = 5 + t;
    const captured = JSON.stringify(w);
    paint();
    assert.equal(JSON.stringify(w), captured);
    const p = sprite(id);
    return [p.width, p.height, p.x, p.y] as const;
  };
  return { ...pile, cue, at };
}

void test('impact axis flattens the actual skin, bulges the middle, recoils and releases exactly', () => {
  const { at, sprite, paint } = squash();
  const normal = at(-0.1);
  const thud = at(0.067);
  const torso = sprite(0);
  assert.ok(
    thud[0] > normal[0] * 1.24 && thud[1] < normal[1] * 0.55,
    JSON.stringify(thud),
  );
  assert.ok(thud[3] > normal[3], 'lower the mass onto the floor');
  const view = torso.children.find((c) => c instanceof Mesh);
  assert.ok(view instanceof Mesh && view.visible && view.batched);
  assert.ok(view.geometry.indices instanceof Uint16Array);
  const vertices = Float32Array.from(view.geometry.positions);
  const stride = Math.sqrt(vertices.length / 2);
  const mid = (stride - 1) / 2;
  const atEdge = (row: number) => vertices[row * stride * 2] ?? 0;
  assert.ok(stride >= 5);
  assert.ok(
    Math.abs(atEdge(0) + atEdge(2 * mid) - 2 * atEdge(mid)) > 0.047,
    'change silhouette, not just scale',
  );
  assert.ok(at(0.235)[1] > normal[1], 'overshoot');
  assert.deepEqual(at(0.81), normal);
  assert.deepEqual(at(0.067), thud);
  assert.equal(sprite(0), torso);
  assert.deepEqual(view.geometry.positions, vertices);
  assert.deepEqual(at(-0.1), normal);
  paint(false);
  assert.equal(view.destroyed, true);
});

void test('world-space direction follows a rotating body and dents the other actor', () => {
  const { at, cue, w, r } = squash(3, 1, 0, 0);
  cue.propId = 91;
  const torso = w.bodies.find((b) => b.id === cue.bodyId);
  if (!torso) assert.fail('Missing torso');
  const rest = at(-0.1);
  const struck = at(0.067);
  assert.ok(struck[0] < rest[0] * 0.58 && struck[1] > rest[1] * 1.2);
  assert.ok(at(0.067, 91)[0] < rest[0] * 0.85);
  torso.angle = Math.PI / 2;
  assert.ok(at(0.067)[1] < rest[1] * 0.58);
  assert.deepEqual(at(0.067, 7), rest, 'unrelated actor is still');
  r.reduced = true;
  assert.deepEqual(at(0.067), rest);
});

void test('each hit grade has its own silhouette, with the same squash in candy mode', () => {
  const heights = ([1, 2, 3] as const).map((grade) => {
    const { r, at } = squash(grade);
    const loaded = at(0.067);
    r.gentle = true;
    assert.deepEqual(at(0.067), loaded);
    return loaded[1];
  });
  const [first, second, third] = heights;
  assert.ok(
    first && second && third && first > second * 1.2 && second > third * 1.3,
  );
});

void test('the baler keeps a bloody print on its own struck side until it fades or leaves the pile', () => {
  const { at, w, r, sprite, cue } = squash(3, 1, 0, 0);
  const target = w.bodies.find((b) => b.id === 91);
  if (!target) assert.fail('Missing baler');
  r.textures.clot = Texture.WHITE;
  if (!cue.contact) assert.fail('Missing contact');
  cue.propId = target.id;
  cue.contact.stain = { u: -0.29, v: -0.04, size: 0.6 };
  at(0.44);
  const baler = sprite(target.id);
  const blood = baler.getChildByLabel('contact-print');
  if (!blood) assert.fail('Missing print');
  const spot = () => baler.toGlobal(blood.position);
  const left = spot();
  assert.ok(left.x < baler.getGlobalPosition().x - 20);
  target.angle = Math.PI;
  target.x += 20;
  at(1.33);
  assert.ok(spot().x > baler.getGlobalPosition().x + 20);
  assert.equal(blood.visible, true);
  r.gentle = true;
  at(1.33);
  assert.equal(blood.visible, false);
  r.gentle = false;
  at(-0.1);
  assert.equal(blood.visible, false);
  at(4.1);
  assert.equal(blood.visible, false);
  target.angle = 0;
  target.x -= 20;
  at(0.44);
  assert.deepEqual(spot(), left);
});

void test('friction releases with the pressure of a passing scrape or boot', () => {
  for (const boot of [false, true]) {
    const { w, cue } = squash(boot ? 3 : 1, 0, 1, 23);
    const head = w.bodies.find((b) => b.id === w.headId);
    if (!head || !cue.contact) assert.fail('Missing cheek or impact');
    if (boot) cue.contact.boot = true;
    const edge = boot ? 148 : 195;
    w.time = cue.at + 0.096;
    cue.y = head.y;
    // Inner corner of the printed cheek on a 115 px face.
    const uv = new Float32Array([5 / 6, 5 / 6]);
    const shift = (distance: number) => {
      cue.x = head.x + distance;
      const pose = strain(w, head);
      if (!pose) return 0;
      const xy = new Float32Array(2);
      buckle(xy, uv, 115, 115, pose);
      const [x = 0, y = 0] = xy;
      return Math.hypot(x - 1 / 3, y - 1 / 3) * 115;
    };
    const near = shift(42);
    assert.ok(near > 15, 'retain the punch at close range');
    assert.equal(shift(edge), 0);
    assert.ok(shift(edge - 3.4) < 0.5, 'no last-frame tug at the rim');
    assert.equal(shift(42), near, 'rewinding restores the bend');
  }
});

void test('a distant transferred load cannot erase a direct blow', () => {
  const { w, cue } = squash(3, 0, 1, 22);
  const head = w.bodies.find((b) => b.id === w.headId);
  if (!head || !w.carnage) assert.fail('Missing cheek or impact');
  const direct: CarnageCue = {
    ...cue,
    id: 'jaw',
    bodyId: head.id,
    at: cue.at - 10 / 120,
    x: head.x + 40,
    y: head.y,
    contact: { nx: 1, ny: 0, grade: 2, speed: 19, slide: -18 },
  };
  w.time = cue.at + 1 / 120;
  w.carnage.cues = [direct];
  const first = strain(w, head);
  if (!first) assert.fail('Missing direct blow');
  cue.y = head.y;
  cue.x = head.x + 194.9;
  w.carnage.cues = [direct, cue];
  const both = strain(w, head);
  if (!both) assert.fail('Missing overlap');
  for (const key of ['x', 'y', 'k', 'drag', 'dx', 'dy'] as const)
    assert.ok(Math.abs(first[key] - both[key]) < 0.001, key);
  cue.x = head.x + 195;
  assert.deepEqual(strain(w, head), first);

  // A later sweep can still be compressing the cheek when an old
  // recoil ends. Expiring the empty pose must not turn the new one.
  direct.at = cue.at - 0.4;
  cue.x = head.x + 138;
  w.time = cue.at + 0.0699;
  const before = strain(w, head);
  w.time += 0.0002;
  const after = strain(w, head);
  if (!before || !after) assert.fail('Missing sweep');
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 0.001);
});
