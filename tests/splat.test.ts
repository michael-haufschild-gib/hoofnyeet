import assert from 'node:assert/strict';
import test from 'node:test';
import { Texture, TextureSource } from 'pixi.js';
import sharp from 'sharp';
import { initPhysics } from '../lib/game/crash';
import { wipeouts, type Wipeout } from '../lib/game/crash/injury/catalogue';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { pressure } from '../lib/game/effects/viscera/press-rig';
import {
  WipeoutActor,
  type InjuryRig,
} from '../lib/game/renderer/wreck/wipeout';
import { CrashSkin } from '../lib/game/renderer/wreck/crash-skin';
import { ROLLOUT_RATE } from '../lib/game/catalogue/encores/link';
import { Pressed } from '../lib/game/effects/viscera/pressed';
import type { ArcadeShot } from '../lib/game/crew/staging';
import { bootPose } from '../lib/game/crew/boot-pose';
import { theatre } from './renderer-theatre';
import { supportedLanding } from './support/landing';

const views = [
  { w: 320, h: 568, x: 165, y: 491 },
  { w: 390, h: 844, x: 208, y: 770 },
  { w: 568, h: 320, x: 267, y: 268 },
  { w: 844, h: 390, x: 501, y: 311 },
];

// The mesh has an intentionally conservative culling rectangle. Inspect
// its actual deformed corners, including during very fast changes of pose.
function bounds(piece: unknown, shot: ArcadeShot) {
  assert.ok(piece instanceof BoundSkin);
  assert.equal(piece.visible, true);
  const a = piece.geometry.positions;
  const m = piece.getGlobalTransform();
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (let i = 0; i < a.length; i += 2) {
    const x = a[i] ?? NaN,
      y = a[i + 1] ?? NaN;
    const px = x * m.a + y * m.c + m.tx;
    const py = x * m.b + y * m.d + m.ty;
    left = Math.min(left, px);
    top = Math.min(top, py);
    right = Math.max(right, px);
    bottom = Math.max(bottom, py);
  }
  const edge = Math.min(left, shot.w - right, top, shot.h - bottom);
  assert.ok(edge > 0, piece.label + ' cropped by ' + -edge);
  return {
    centre: (left + right) / 2,
    right,
    left,
    top,
    bottom,
    label: piece.texture.label,
  };
}

async function authored(id: Wipeout) {
  const file: { default: InjuryRig } = await import(
    `../assets/source-art/wipeouts/rigs/${id}.json`
  );
  return pressure(file.default.imprint);
}

function wound(id: Wipeout) {
  return { wound: { id, tier: 4 as const, at: 0 }, attachments: [], cues: [] };
}

void test('every booked print and escaping prop stays in shot through both presses and a camera kick', async (t) => {
  const { r } = theatre(t);
  const press = new Pressed();
  t.after(() => {
    press.view.destroy({ children: true });
    r.dispose();
  });
  await Promise.all([initPhysics(), r.load()]);
  const { state, frame } = supportedLanding(11);
  r.cast.finish.injury.visible = true;
  for (const id of wipeouts) {
    const info = await sharp(
      'public/arcade/wipeout-' + id + '.webp',
    ).metadata();
    assert.deepEqual([info.width, info.height], [504, 968]);
    await r.clinic.prepare(r, id, 'buttercup');
    const w = { ...frame, carnage: wound(id) };
    state.wreck = w;
    const cast = r.clinic.imprint(r, state) ?? assert.fail(id);
    assert.equal(cast?.texture.label, 'wipeout-' + id + '-9');
    assert.deepEqual(cast.reaction, await authored(id));
    assert.equal(cast.jets?.texture.label, 'wipeout-' + id + '-13');
    for (const view of views) {
      type Box = ReturnType<typeof bounds>;
      const pose = (clock: number): { flat: Box; prop: Box } => {
        const shake = 10 * Math.cos(clock * 35);
        const shot = {
          ...view,
          x: view.x + shake,
          top: 51,
          bottom: view.h - 32,
          zoom: 0.74,
        };
        w.time = frame.time + clock;
        const { unit } = bootPose(shot, 0.8, 0.3, clock, 1, false, state.world);
        r.clinic.finish(r, state, shot);
        press.draw(r.textures, shot, unit, clock, false, false, cast);
        const flat = bounds(press.view.children[0], shot);
        assert.equal(flat.label, cast.texture.label);
        const prop = bounds(r.cast.finish.injury.children[0], shot);
        return { flat, prop };
      };
      const saved = pose(0.427);
      let last = pose(0).prop.centre;
      for (let i = 1; i <= 64; i++) {
        const { prop } = pose(i / 60);
        assert.ok(
          Math.abs(prop.centre - last) < view.w * 0.3,
          id + ' jumped across screen',
        );
        last = prop.centre;
      }
      assert.deepEqual(pose(0.427), saved);
    }
  }
});

void test('Gentle, legacy, retired and offline prints fall back to the selected coat without retaining a reaction', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await Promise.all([initPhysics(), r.load()]);
  const { state, frame } = supportedLanding(11);
  state.wreck = { ...frame, carnage: wound('burger') };
  r.outfit.ponyId = 'midnight';
  const stock = r.ponyTexture('flatButtercup');
  assert.notEqual(stock, r.textures.flatButtercup);
  const normal = () =>
    assert.deepEqual(r.clinic.imprint(r, state), { texture: stock });
  await r.clinic.prepare(r, 'burger', 'buttercup');
  assert.deepEqual(
    r.clinic.imprint(r, state)?.reaction,
    await authored('burger'),
  );
  r.gentle = true;
  normal();
  r.gentle = false;
  const page = new Texture({
    source: new TextureSource({ width: 504, height: 504 }),
  });
  t.after(() => page.destroy(true));
  const load = t.mock.method(r.artwork, 'load', async () => page);
  await r.clinic.prepare(r, 'twins', 'buttercup');
  normal();
  state.wreck.carnage = wound('twins');
  normal();
  load.mock.restore();
  t.mock.method(r.artwork, 'load', async () => {
    throw Error('Offline');
  });
  state.wreck.carnage = wound('roast');
  await r.clinic.prepare(r, 'roast', 'buttercup');
  normal();
  state.wreck = frame;
  normal();
  state.wreck = null;
  assert.equal(r.clinic.imprint(r, state), undefined);
});

void test('a punch and a burp animate distinct faces with space for the prop, then return it to the right drawing on seek', async (t) => {
  await initPhysics();
  const { frame } = supportedLanding(11);
  const body = {
    id: 0,
    x: 0,
    y: 0,
    w: 128,
    h: 128,
    angle: 0,
    part: 'surprisedHead',
    tint: 0xffffff,
    alpha: 1,
    boss: false,
  };
  const page = new Texture({
    source: new TextureSource({ width: 504, height: 800 }),
  });
  const skin = new CrashSkin();
  t.after(() => {
    skin.destroy({ children: true });
    page.destroy(true);
  });
  for (const id of wipeouts) {
    const file: { default: InjuryRig } = await import(
      `../assets/source-art/wipeouts/rigs/${id}.json`
    );
    const actor = new WipeoutActor(id, file.default, page);
    const damage = wound(id);
    function cue(
      move: 'recoil' | 'belch',
      age: number,
      reduced = false,
      busy = false,
    ) {
      const at = 3 * ROLLOUT_RATE;
      const w = {
        ...frame,
        show: undefined,
        time: at + age * ROLLOUT_RATE,
        carnage: { ...damage, retort: { at, move, both: move === 'belch' } },
      };
      actor.sample(w, damage.wound, reduced, busy);
      skin.fit(Texture.WHITE, 128, 128);
      skin.position.set(0, 0);
      skin.rotation = 0;
      actor.bend(body, true, skin);
      const prop = skin.children.find((child) => child instanceof BoundSkin);
      const part = prop instanceof BoundSkin && prop.visible ? prop : undefined;
      if (part) {
        const measured = part.geometry.bounds.rectangle;
        assert.deepEqual(part.boundsArea, measured);
      }
      return {
        face: actor.skin({ ponyTexture: () => Texture.WHITE }, body, true)
          ?.label,
        part: part?.texture.label,
        pose: part?.geometry.positions.slice(),
      };
    }
    try {
      const open = cue('recoil', 0.232);
      assert.equal(open.face, 'wipeout-' + id + '-10');
      assert.equal(open.part, 'wipeout-' + id + '-12');
      const second = cue('belch', 0.274);
      assert.equal(second.face, 'wipeout-' + id + '-11');
      assert.equal(second.part, open.part);
      assert.notDeepEqual(second.pose, open.pose);
      assert.equal(cue('belch', 0.218, true).part, undefined);
      assert.equal(cue('recoil', 0.238, false, true).part, undefined);
      assert.equal(cue('belch', 1).part, undefined);
      assert.equal(cue('recoil', -2.78).part, 'wipeout-' + id + '-8');
      assert.deepEqual(cue('recoil', 0.232), open);
    } finally {
      actor.dispose();
    }
  }
});
