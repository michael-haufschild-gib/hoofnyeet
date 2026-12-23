import { spineReader } from './support/spine/runtime';
import { wipeouts } from '../lib/game/crash/injury/catalogue';
import { biteRig } from '../lib/game/effects/deluge/ambush/rig';
import { anatomyRig } from '../lib/game/art/anatomy/rig';
import type { InjuryRig } from '../lib/game/renderer/wreck/wipeout';
import eyelids from '../lib/game/art/spine/eyelids.json';
import flight from '../lib/game/art/spine/flight.json';
import audience from '../lib/game/art/spine/audience.json';
import gesture from '../lib/game/effects/viscera/gesture.json';
import { offcutRig } from '../lib/game/effects/viscera/offcut-rig';
import { splashRig } from '../lib/game/effects/viscera/shoes/splash-rig';
import { surgeRig } from '../lib/game/effects/viscera/shoes/surge-rig';
import { pressedRig } from '../lib/game/effects/viscera/press-rig';
import { footRig } from '../lib/game/effects/viscera/foot-rig';
import { WILD_FEET } from '../lib/game/catalogue/shoes/footwear';
import { WORLDS } from '../lib/game/content';
import { bookSpecial, scoreFor } from '../lib/game/special/repertory';
import { bookRival, rivalRig } from '../lib/game/art/rivals/company';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MeshAttachment,
  MixBlend,
  MixDirection,
  Physics,
  RegionAttachment,
  Skeleton,
} from '@esotericsoftware/spine-core';
import { Sprite, Texture } from 'pixi.js';
import { Regions } from '../lib/game/art/spine/regions';
import { SkeletonPose } from '../lib/game/art/spine/skeleton';
import { BoundSkin } from '../lib/game/art/spine/skin';
import buttercup from '../lib/game/art/spine/buttercup.json';
import surrender from '../lib/game/art/spine/surrender.json';

function close(actual: number, expected: number, label: string) {
  if (!(Math.abs(actual - expected) < 0.0001))
    assert.fail(label + ' got ' + actual + ' expected ' + expected);
}

const shoes = [...WORLDS.map(({ id }) => id), ...WILD_FEET];
const files = {
  anatomy: anatomyRig(),
  flight,
  eyelids,
  audience,
  gesture,
  pressed: pressedRig(),
  'pressure-wave': surgeRig(),
  'sweet-tooth': biteRig(),
  buttercup,
  surrender,
  ...Object.fromEntries(
    WORLDS.map(({ id }) => ['offcut-' + id, offcutRig(id)]),
  ),
  ...Object.fromEntries(wipeouts.map((id) => ['impact-' + id, splashRig(id)])),
  ...Object.fromEntries(shoes.map((id) => ['foot-' + id, footRig(id)])),
};
async function rivals() {
  return Promise.all(
    WORLDS.map(async ({ id }) => {
      await bookRival(id);
      const rig = rivalRig(id);
      if (!rig) assert.fail('Missing rival ' + id);
      return ['rival-' + id, rig] as const;
    }),
  );
}

void test('Spine 4.2 imports all stage rigs and matches every joint through reverse cuts', async () => {
  for (const [actor, sheet] of [
    ...Object.entries(files),
    ...(await rivals()),
    ...(await specials()),
    ...(await injuries()),
  ]) {
    const source = spineReader();
    const data = source.readSkeletonData(sheet);
    const reference = new Skeleton(data);
    const pose = new SkeletonPose(sheet);
    assert.equal(data.bones.length, sheet.bones.length);
    assert.equal(data.slots.length, sheet.slots.length);
    assert.equal(data.animations.length, Object.keys(sheet.animations).length);
    for (const clip of data.animations) {
      for (const t of [0, 0.08, 0.42, 0.96, 1, 1.15, 0.34, 0]) {
        const time = t * clip.duration;
        reference.setToSetupPose();
        clip.apply(
          reference,
          0,
          time,
          false,
          [],
          1,
          MixBlend.replace,
          MixDirection.mixIn,
        );
        reference.updateWorldTransform(Physics.update);
        pose.apply(clip.name, time);
        for (const b of reference.bones) {
          const label =
            actor + ' ' + clip.name + ' ' + b.data.name + ' @ ' + time;
          const joint = pose.bone(b.data.name);
          close(joint.x, b.worldX, label);
          close(joint.y, -b.worldY, label);
          close(joint.a, b.a, label);
          close(joint.b, -b.c, label);
          close(joint.c, -b.b, label);
          close(joint.d, b.d, label);
        }
      }
    }
  }
});

type Binding = ConstructorParameters<typeof BoundSkin>[3];
function compareMeshes(
  sheet: ConstructorParameters<typeof SkeletonPose>[0],
  meshes: Record<string, Record<string, Binding>>,
) {
  const source = spineReader();
  const data = source.readSkeletonData(sheet);
  const reference = new Skeleton(data);
  const pose = new SkeletonPose(sheet);
  let checked = 0;
  for (const [name, row] of Object.entries(meshes)) {
    const slot = reference.findSlot(name);
    if (!slot) assert.fail(name);
    for (const [part, item] of Object.entries(row)) {
      const mesh: unknown = data.defaultSkin?.getAttachment(
        slot.data.index,
        part,
      );
      if (!(mesh instanceof MeshAttachment)) assert.fail(part);
      const patch = new BoundSkin(name, Texture.EMPTY, pose, item);
      const vertices: Float32Array = new Float32Array(mesh.worldVerticesLength);
      try {
        for (const clip of data.animations) {
          const time = clip.duration * 0.425;
          reference.setToSetupPose();
          clip.apply(
            reference,
            0,
            time,
            false,
            [],
            1,
            MixBlend.replace,
            MixDirection.mixIn,
          );
          reference.updateWorldTransform(Physics.update);
          mesh.computeWorldVertices(slot, 0, vertices.length, vertices, 0, 2);
          pose.apply(clip.name, time);
          patch.deform();
          const xy = patch.geometry.positions;
          assert.equal(xy.length, vertices.length);
          for (const [i, value] of vertices.entries())
            close(
              (xy[i] ?? NaN) * (i % 2 ? -item.height : item.width),
              value,
              name,
            );
        }
      } finally {
        patch.destroy();
      }
      checked++;
    }
  }
  return checked;
}

void test('the six first bites match the Spine 4.2 runtime across all eighteen attachments', () => {
  const rig = files['sweet-tooth'];
  const attachments = rig.skins[0]?.attachments;
  if (!attachments) assert.fail('missing bite sheets');
  assert.equal(compareMeshes(rig, attachments), 18);
});

void test('the torn coat, loose organs and four flailing limbs match Spine in every cutaway', () => {
  const rig = files.anatomy;
  const pieces = rig.skins[0]?.attachments;
  if (!pieces) assert.fail('missing torn coat');
  assert.equal(compareMeshes(rig, pieces), 115);
});

void test('every weighted pony vertex matches Spine including the folded legs and tail tip', () => {
  const art = buttercup.skins[0]?.attachments;
  if (!art) assert.fail('missing skin');
  const { head: _face, ...meshes } = art;
  assert.equal(compareMeshes(buttercup, meshes), 10);
  const flat =
    files.pressed.skins[0]?.attachments ?? assert.fail('No pressed skin');
  assert.equal(compareMeshes(files.pressed, flat), 1);
});

void test('every weighted toe, heel and ankle matches Spine in both windup and weight transfer', () => {
  for (const id of shoes) {
    const rig = footRig(id);
    const art = rig.skins[0]?.attachments;
    if (!art) assert.fail('missing shoe ' + id);
    assert.equal(compareMeshes(rig, art), 1, id);
  }
});

function checkCorners(
  sprite: Sprite,
  slot: Skeleton['slots'][number],
  image: RegionAttachment,
  label: string,
) {
  const expected = new Float32Array(8);
  image.computeWorldVertices(slot, expected, 0, 2);
  sprite.updateLocalTransform();
  const hw = sprite.texture.width / 2;
  const hh = sprite.texture.height / 2;
  for (const [i, corner] of [
    { x: -hw, y: hh },
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
  ].entries()) {
    const p = sprite.localTransform.apply(corner);
    close(p.x, expected[2 * i] ?? NaN, label + ' x' + i);
    close(p.y, -(expected[2 * i + 1] ?? NaN), label + ' y' + i);
  }
}

function compareCostumes(actor: Regions, reference: Skeleton, label: string) {
  assert.equal(actor.children.length, reference.drawOrder.length);
  for (const [i, slot] of reference.drawOrder.entries()) {
    const sprite = actor.children[i];
    if (!(sprite instanceof Sprite)) assert.fail(label + ' missing slot ' + i);
    assert.equal(sprite.label, slot.data.name, label + ' order');
    const image = slot.getAttachment();
    assert.equal(
      sprite.visible,
      !!image,
      label + ' visibility ' + sprite.label,
    );
    if (!(image instanceof RegionAttachment)) continue;
    assert.equal(sprite.texture.label, image.path, label + ' sheet');
    checkCorners(sprite, slot, image, label + ' ' + sprite.label);
  }
}

void test('mobile cast tracks all four corners, mirrored props, disappearing jaws and reverse layer changes in Spine', async () => {
  for (const [name, rig] of await rivals()) {
    const reader = spineReader();
    const data = reader.readSkeletonData(rig);
    const reference = new Skeleton(data);
    const actor = new Regions(rig);
    const art: Record<string, Texture> = {};
    for (const slot of Object.values(rig.skins[0]?.attachments ?? {})) {
      for (const label of Object.keys(slot ?? {}))
        art[label] ??= new Texture({ source: Texture.WHITE.source, label });
    }
    try {
      actor.dress(art);
      for (const action of ['struck', 'pitch', 'struck', 'idle']) {
        const clip = data.findAnimation(action);
        if (!clip) assert.fail(name + ' ' + action);
        for (const t of [
          0, 0.041, 0.101, 0.15, 0.501, 0.708, 0.902, 1, 0.34, 0.065,
        ]) {
          reference.setToSetupPose();
          clip.apply(
            reference,
            0,
            t,
            false,
            [],
            1,
            MixBlend.replace,
            MixDirection.mixIn,
          );
          reference.updateWorldTransform(Physics.update);
          actor.pose.apply(action, t);
          actor.costume(action, t);
          actor.resolve();
          compareCostumes(actor, reference, name + ' ' + action + ' ' + t);
        }
      }
    } finally {
      actor.destroy({ children: true });
      Object.values(art).forEach((t) => t.destroy(false));
    }
  }
});

async function specials() {
  await Promise.all(WORLDS.map(({ id }) => bookSpecial(id)));
  const pages = [...WORLDS.map(({ id }) => id), 'air', 'ground'] as const;
  return pages.map((page) => {
    const rig = scoreFor(page);
    if (!rig) assert.fail('Missing SPECIAL ' + page);
    return ['special-' + page, rig] as const;
  });
}

void test('the weighted cast of all 78 SPECIAL actions matches the Spine player', async () => {
  let count = 0;
  for (const [name, sheet] of await specials()) {
    const skins = sheet.skins[0]?.attachments;
    if (!skins) assert.fail(name);
    assert.ok(compareMeshes(sheet, skins) >= 9, name);
    count += Object.keys(sheet.marks).length;
  }
  assert.equal(count, 78);
});

async function injuries() {
  return Promise.all(
    wipeouts.map(async (id) => {
      const book: { default: InjuryRig } = await import(
        `../assets/source-art/wipeouts/rigs/${id}.json`
      );
      return ['wipeout-' + id, book.default] as const;
    }),
  );
}

void test('the loose part in every injury matches its weighted Spine rig', async () => {
  for (const [name, sheet] of await injuries()) {
    const prop = sheet.skins[0]?.attachments.prop ?? assert.fail(name);
    assert.equal(compareMeshes(sheet, { prop }), 2, name);
  }
});

void test('all fifteen prints deform like their individual Spine performances', async () => {
  const acts = new Set<string>();
  for (const [name, sheet] of await injuries()) {
    assert.deepEqual(
      Object.keys(sheet.imprint ?? {}).sort(),
      ['cap', 'muzzle', 'tongue'],
      name,
    );
    const rig = pressedRig(name + '-9', sheet.imprint);
    const skin = rig.skins[0]?.attachments ?? assert.fail(name);
    assert.equal(skin.pony.flat.path, name + '-9');
    assert.equal(compareMeshes(rig, skin), 1, name);
    acts.add(JSON.stringify(rig.animations.press));
  }
  assert.equal(acts.size, wipeouts.length);
});

void test('the wet pressure fronts and themed jets match the Spine player', () => {
  const wave = files['pressure-wave'];
  assert.equal(compareMeshes(wave, wave.skins[0]?.attachments ?? {}), 2);
  const hits = new Set<string>();
  for (const id of wipeouts) {
    const rig = splashRig(id);
    const skin = rig.skins[0]?.attachments ?? assert.fail(id);
    assert.equal(compareMeshes(rig, skin), 1, id);
    hits.add(JSON.stringify(rig.animations.hit));
  }
  assert.equal(hits.size, wipeouts.length);
});
