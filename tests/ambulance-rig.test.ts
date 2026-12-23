import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MeshAttachment,
  MixBlend,
  MixDirection,
  Physics,
  Skeleton,
} from '@esotericsoftware/spine-core';
import { Container, Graphics, Texture } from 'pixi.js';
import { SkeletonPose } from '../lib/game/art/spine/skeleton';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { ambulanceRig } from '../lib/game/effects/rescue/rig';
import { RescueVan, type VanPose } from '../lib/game/effects/rescue/van';
import { spineReader } from './support/spine/runtime';

function near(actual: number, expected: number) {
  assert.ok(
    Math.abs(actual - expected) < 0.0001,
    actual + ' should be ' + expected,
  );
}

function frame(jump: Partial<VanPose> = {}): VanPose {
  return Object.freeze({
    age: 0.1,
    travel: 0,
    nose: 0,
    tail: 0,
    frontAge: -1,
    rearAge: -1,
    frontTravel: 0,
    rearTravel: 0,
    gentle: false,
    reduced: false,
    ...jump,
  });
}

function setUp() {
  const texture = new Texture({ source: Texture.WHITE.source });
  const items = [
    'rescue',
    'honchoFace',
    'honchoBody',
    'honchoWing',
    'honchoProp',
    'clot',
    'droplet',
    'eyeball-right',
    'tooth',
    'bloodshot',
  ];
  const art = Object.fromEntries(items.map((key) => [key, texture]));
  const van = new RescueVan(art);
  return { van, texture };
}

function member(view: Container, label: string) {
  const child = view.getChildByLabel(label, true);
  if (!child) assert.fail('Missing ' + label);
  return child;
}

function point(v: RescueVan, slot: string, i: number) {
  const part = member(v.view, slot);
  if (!(part instanceof BoundSkin)) assert.fail('No mesh for ' + slot);
  const positions = part.geometry.positions;
  const at = i < 0 ? positions.length + 2 * i : 2 * i;
  return {
    x: positions[at]! * part.scale.x,
    y: positions[at + 1]! * part.scale.y,
  };
}

void test('Spine 4.2 imports the ambulance and keeps the driver on the cab through the impact clips', () => {
  const data = spineReader().readSkeletonData(ambulanceRig);
  const hero = new Skeleton(data);
  const pose = new SkeletonPose(ambulanceRig);
  assert.deepEqual(
    data.animations.map((a) => a.name),
    ['ride', 'brake', 'ejection'],
  );
  assert.equal(data.bones.length, 13);
  for (const slot of ['front', 'rear', 'cab']) {
    const sheet = hero.findSlot(slot)?.getAttachment();
    assert.ok(sheet instanceof MeshAttachment);
    assert.equal(sheet.path, 'rescue');
    assert.ok(sheet.bones && sheet.bones.length > 44);
    assert.ok(
      sheet.worldVerticesLength <= 200,
      'each plate fits the Pixi mesh batch',
    );
  }
  for (const clip of data.animations) {
    for (const time of [clip.duration, 0.094, 0.038, 0.162, 0]) {
      hero.setToSetupPose();
      clip.apply(
        hero,
        0,
        time,
        false,
        [],
        1,
        MixBlend.replace,
        MixDirection.mixIn,
      );
      hero.updateWorldTransform(Physics.update);
      pose.apply(clip.name, time);
      for (const joint of hero.bones) {
        const b = pose.bone(joint.data.name);
        near(b.x, joint.worldX);
        near(b.y, -joint.worldY);
        near(b.a, joint.a);
        near(b.b, -joint.c);
      }
    }
  }
});

void test('both tyres turn with distance and keep the road under them as their own suspension rises', () => {
  const { van, texture } = setUp();
  van.draw(frame());
  const radius = 0.14 * 256;
  near(van.view.width, 256);
  const start = point(van, 'front-tyre', 0);
  near(start.x, 0.206 * 256 + 0.9 * radius);
  near(start.y, -radius);
  for (const [front, rear] of [
    [0.155, 0],
    [0, 0.14],
    [0.12, 0.11],
    [0, 0],
  ] as const) {
    const contact = frame({
      nose: front,
      tail: rear,
      travel: (0.14 * Math.PI) / 2,
    });
    van.draw(contact);
    for (const [name, centre, rise] of [
      ['front', 0.206, front],
      ['rear', -0.273, rear],
    ] as const) {
      const hub = point(van, name + '-tyre', -1);
      const tread = point(van, name + '-tyre', 0);
      near(hub.x, centre * 256);
      near(hub.y, -rise * 256 - radius);
      near(tread.x, hub.x);
      near(tread.y, -rise * 256);
    }
    const tip = point(van, 'coachwork', 0),
      tail = point(van, 'coachwork', 27);
    assert.equal(Math.sign(tip.y - tail.y), Math.sign(rear - front));
  }
  van.dispose();
  assert.equal(texture.destroyed, false);
  texture.destroy(false);
});

void test('the front hits first, the windscreen catches the eye, then the rear throws the driver and carries its own stamp', () => {
  const { van, texture } = setUp();
  const driver = member(van.view, 'bill');
  const glass = member(van.view, 'windscreen-crack');
  const front = member(member(van.view, 'front-hub'), 'wet-rubber');
  const rear = member(member(van.view, 'rear-hub'), 'wet-rubber');
  const spray = member(van.view, 'splat');
  const beacon = member(van.view, 'beacon');
  if (!(beacon instanceof Graphics)) assert.fail('No lamp');
  const lamps = beacon.context;
  van.draw(frame());
  const seated = driver.y;
  assert.ok(
    !front.visible && !rear.visible && !spray.visible && !glass.visible,
  );
  const first = frame({ frontAge: 0.071, frontTravel: 0.16, nose: 0.12 });
  van.draw(first);
  const before = {
    x: driver.x,
    y: driver.y,
    tread: front.rotation,
    point: point(van, 'coachwork', 0),
  };
  assert.ok(front.visible && !rear.visible && spray.visible && !glass.visible);
  const hit = frame({
    frontAge: 0.32,
    rearAge: 0.12,
    travel: 1.1,
    frontTravel: 0.71,
    rearTravel: 0.231,
    tail: 0.112,
  });
  van.draw(hit);
  assert.equal(rear.visible, true);
  assert.equal(glass.visible, true);
  assert.ok(driver.y < seated - 66);
  near(rear.rotation, 0.231 / 0.14);
  near(front.rotation, 0.71 / 0.14);
  van.draw(frame({ ...hit, gentle: true }));
  assert.ok(!front.visible && !rear.visible && !spray.visible);
  van.draw(frame({ ...hit, reduced: true }));
  assert.ok(driver.y > seated - 38);
  const glow = beacon.alpha;
  van.draw(frame({ ...hit, reduced: true, age: 0.29 }));
  near(beacon.alpha, glow);
  van.draw(first);
  assert.deepEqual(
    {
      x: driver.x,
      y: driver.y,
      tread: front.rotation,
      point: point(van, 'coachwork', 0),
    },
    before,
  );
  assert.ok(!glass.visible && !rear.visible);
  van.draw(frame());
  assert.ok(!front.visible && !spray.visible);
  near(driver.y, seated);
  const face = member(van.view, 'front-tyre');
  if (!(face instanceof BoundSkin)) assert.fail('No wheel');
  const buffer = face.geometry.getBuffer('aPosition');
  van.dispose();
  assert.equal(lamps.destroyed, true);
  assert.equal(buffer.destroyed, true);
  assert.equal(texture.destroyed, false);
  texture.destroy(false);
});
