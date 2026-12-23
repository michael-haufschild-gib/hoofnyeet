import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Texture, Container, Sprite } from 'pixi.js';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { BigFinish } from '../lib/game/crew/stomp';
import { initPhysics } from '../lib/game/crash';
import { wipeouts, type Wipeout } from '../lib/game/crash/injury/catalogue';
import { supportedLanding } from './support/landing';
import { woundCells } from '../lib/game/crash/injury/cells';

const phone = {
  x: 171,
  y: 486,
  w: 320,
  h: 568,
  top: 67,
  bottom: 511,
  zoom: 0.74,
};
const names = [
  'stomp-farm',
  'clot',
  'splinter',
  'angrySteak',
  'bloodshot',
  'bloodCrown',
  'flatButtercup',
  'quaver',
  'teeth',
  'eyeball-up',
  'wagonWheel',
  'helmet',
  'tooth',
  'tongueBed',
  'sausage',
  'brain',
  'bumble',
  'bone',
  'cube',
  'bouquet',
  'redGlove',
  'party-cone',
  'donut',
  'pickle',
  'cheese',
  'ghost-head',
  'eye',
];

void test('older cached injuries preserve all their physical cells and skip the new jets', () => {
  const all = Object.values(woundCells());
  assert.equal(all.length, 14);
  for (const [height, count] of [
    [504, 9],
    [632, 10],
    [800, 13],
    [968, 14],
  ] as const) {
    assert.deepEqual(Object.values(woundCells(height)), all.slice(0, count));
  }
});

function assertIntact(mesh: BoundSkin) {
  const xy = mesh.geometry.positions;
  const faces = mesh.geometry.indices;
  for (let i = 0; i < faces.length; i += 3) {
    const a = 2 * (faces[i] ?? -1),
      b = 2 * (faces[i + 1] ?? -1),
      c = 2 * (faces[i + 2] ?? -1);
    const x = (n: number) => xy[n] ?? NaN;
    const y = (n: number) => xy[n + 1] ?? NaN;
    const area = (x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a));
    assert.ok(area < -0.000001, 'fold or gap on jet triangle ' + i / 3);
  }
}

function foreground(view: Container, bits: string[]) {
  for (const part of view.children) {
    if (!part.visible) continue;
    if (part instanceof Sprite) bits.push(part.texture.label ?? '');
    else foreground(part, bits);
  }
}

void test('each supported hit has two themed fragments and an unbroken, seekable pressure wave on its frozen frame', async (t) => {
  await initPhysics();
  const { frame } = supportedLanding(11);
  const art = Object.fromEntries(
    [...names, ...wipeouts].map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  const finish = new BigFinish(art);
  t.after(() => {
    finish.view.destroy({ children: true });
    for (const t of Object.values(art)) t.destroy(false);
  });
  Object.defineProperties(finish.award, {
    width: { get: () => 138 },
    height: { get: () => 35 },
  });
  const jets =
    finish.view.getChildByLabel('impact-jets') ?? assert.fail('no hit layer');
  function paint(dt: number, id?: Wipeout, gentle = false, reduced = false) {
    const texture = art.flatButtercup ?? assert.fail();
    const ink = id && art[id];
    finish.draw(
      phone,
      'farm',
      { ...frame, time: frame.time + dt },
      reduced,
      0.34,
      gentle,
      undefined,
      undefined,
      { texture, jets: id && ink ? { id, texture: ink } : undefined },
    );
    assert.equal(
      jets.visible,
      !!id && !gentle && !reduced && dt >= 0 && dt < 0.263,
    );
    if (!jets.visible) return;
    const area = jets.children[0];
    assert.ok(area instanceof BoundSkin);
    assert.equal(area.texture.label, id);
    assertIntact(area);
    const edge = area.geometry.bounds.rectangle;
    assert.ok(jets.x + area.scale.x * edge.left > 0);
    assert.ok(jets.x + area.scale.x * edge.right < phone.w);
    return area.geometry.positions.slice();
  }
  const first = paint(0, 'ghost');
  const visions = new Set<string>();
  const pieces = new Set<string>();
  for (const id of wipeouts) {
    const start = paint(0, id);
    visions.add(String(start));
    const bits: string[] = [];
    foreground(finish.view, bits);
    pieces.add(
      bits
        .filter((b) => !['clot', 'bloodCrown', 'flatButtercup'].includes(b))
        .join(','),
    );
    for (let n = 1; n <= 32; n++) paint(n / 120, id);
    assert.deepEqual(paint(0, id), start);
    paint(0, id, true);
    paint(0, id, false, true);
    paint(0);
  }
  assert.deepEqual(paint(0, 'ghost'), first);
  assert.equal(visions.size, wipeouts.length);
  assert.equal(pieces.size, wipeouts.length);
});
