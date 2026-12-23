import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Sprite, Texture } from 'pixi.js';
import { trampolineBed } from '../lib/game/art/trampoline';
import { createGame, TRACK, jumpTarget } from '../lib/game/game-state';
import { theatre } from './renderer-theatre';

async function rig(t: TestContext) {
  const { r } = theatre(t);
  await r.load();
  const s = createGame();
  Object.assign(s, {
    phase: 'runup',
    reactive: true,
    speed: 300,
    sceneTime: 3.1,
  });
  r.world.position.set(-TRACK.trampoline + 220, 332);
  r.w = 440;
  r.h = 390;
  r.textures.tooth = Texture.WHITE;
  const view = r.world.getChildByLabel('wind-up-teeth');
  if (!view) assert.fail('The oral trampoline is missing');
  const tongue = view.getChildByLabel('tongue-bed');
  const lower = view.getChildByLabel('lower-plate');
  const upper = view.getChildByLabel('upper-plate');
  const molar = view.getChildByLabel('loose-molar');
  if (
    !(
      tongue instanceof Mesh &&
      lower instanceof Mesh &&
      upper instanceof Sprite &&
      molar instanceof Sprite
    )
  )
    assert.fail('Missing jaw rig');
  const draw = () => {
    r.track.clear();
    r.gnashers?.draw(r.track, s, r.reduced, r);
  };
  return { s, r, draw, view, tongue, upper, lower, molar };
}

void test('a lopsided landing compresses a single tongue at the true point of contact, including outermost strikes', async (t) => {
  const { r, s, draw, tongue, lower, upper } = await rig(t);
  const points = tongue.geometry.positions;
  const tongueSource = tongue.texture.source;
  for (const plate of [tongue, lower]) {
    assert.equal(plate.texture.source, upper.texture.source);
    assert.equal(plate.batched, true);
    assert.ok(plate.geometry.indexBuffer.data instanceof Uint16Array);
    assert.equal(
      plate.geometry.indexBuffer.data.byteLength,
      plate.geometry.indexBuffer.descriptor.size,
    );
  }
  assert.ok(r.textures.tongueBed?.frame.width === 469);
  s.phase = 'compression';
  for (const load of [-89, -67, 0, 43, 79, 89]) {
    s.x = TRACK.trampoline + load;
    for (const age of [0, 0.07, 0.24, 0.37, 0.48]) {
      s.phaseTime = age;
      draw();
      const bed = trampolineBed(s);
      assert.equal(tongue.geometry.positions, points);
      let contact = false;
      let last = -Infinity;
      for (let i = 0; i < points.length; i += 4) {
        const x = points[i] ?? NaN;
        const y = points[i + 1] ?? NaN;
        const bottom = points[i + 3] ?? NaN;
        assert.ok(x > last);
        last = x;
        assert.ok(Math.abs(y - bed.top(x)) < 0.001);
        if (x === bed.load) contact = true;
        assert.ok(bottom > y && bottom <= bed.springFoot);
        const gum = lower.geometry.positions;
        assert.ok((gum[i + 1] ?? Infinity) < bottom);
        assert.ok((gum[i + 3] ?? Infinity) <= 0);
        assert.ok((gum[i + 3] ?? -Infinity) > (gum[i + 1] ?? Infinity));
      }
      assert.equal(contact, true, 'A column follows the exact landing load');
    }
  }
  const tongueBuffer = tongue.geometry.getBuffer('aPosition');
  r.dispose();
  assert.equal(tongueBuffer.destroyed, true);
  assert.equal(tongueSource.destroyed, true);
});

void test('the mouth opens on green, ejects its loose gold filling on launch and rewinds cleanly after going off screen', async (t) => {
  const { r, s, draw, upper, view, molar } = await rig(t);
  s.x = jumpTarget(s).start - 170;
  draw();
  const asleep = upper.y;
  s.x = jumpTarget(s).center;
  draw();
  assert.ok(upper.y < asleep - 28);
  assert.equal(molar.visible, true);
  const fitted = molar.x;
  Object.assign(s, {
    phase: 'flight',
    launched: true,
    quality: 0.97,
    phaseTime: 0.23,
  });
  draw();
  const atLaunch = [molar.x, molar.y, molar.rotation, upper.y];
  const order = view.children.slice();
  assert.ok(molar.visible && molar.x > fitted + 28 && molar.y < upper.y - 20);
  r.world.x = -3200;
  draw();
  assert.equal(view.visible, false);
  assert.equal(view.children.length, 0);
  s.phaseTime = 1.7;
  r.world.x = -TRACK.trampoline + 220;
  draw();
  assert.equal(view.visible, true);
  assert.deepEqual(view.children, order);
  assert.equal(molar.visible, false);
  s.phaseTime = 0.23;
  draw();
  assert.deepEqual([molar.x, molar.y, molar.rotation, upper.y], atLaunch);
  r.reduced = true;
  draw();
  assert.equal(molar.visible, false);
  r.world.x = -3200;
  draw();
  r.dispose();
  assert.ok(order.every((p) => p.destroyed));
});

void test('the enamel promise folds out of the approach, then flips over on a miss', async (t) => {
  const { r, s, draw, view, upper } = await rig(t);
  s.x = jumpTarget(s).center;
  draw();
  assert.ok(r.labels.every((label) => label.text !== 'TRAMPOLINE'));
  const board = view.getChildByLabel('dental-sign');
  if (!board) assert.fail('Missing mechanical sign');
  const front = board.getChildByLabel('promise', true);
  const back = board.getChildByLabel('apology', true);
  if (!front || !back) assert.fail('Missing sign faces');
  assert.ok(board.visible && front.visible && !back.visible);
  const openY = board.y;
  assert.ok(openY < upper.y - 44);
  Object.assign(s, { phase: 'approach', phaseTime: 0.23 });
  draw();
  assert.equal(board.visible, false);
  Object.assign(s, { phase: 'compression', phaseTime: 0.24 });
  draw();
  assert.equal(board.visible, false);
  Object.assign(s, { failed: true, phase: 'landing', phaseTime: 1.04 });
  draw();
  assert.ok(board.visible && !front.visible && back.visible);
  assert.ok(board.y > openY);
  r.reduced = true;
  Object.assign(s, { failed: false, phase: 'runup' });
  draw();
  assert.ok(board.visible && front.visible && !back.visible);
  Object.assign(s, { phase: 'approach', phaseTime: 0.04 });
  draw();
  assert.equal(board.visible, false);
  r.dispose();
});
