import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { type Container, Sprite, Texture } from 'pixi.js';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { STOMP_WINDUP } from '../lib/game/catalogue/crash-show';
import { WILD_FEET } from '../lib/game/catalogue/shoes/footwear';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { WORLDS } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { bootPose } from '../lib/game/crew/boot-pose';
import { BigFinish, stompShot } from '../lib/game/crew/stomp';
import { supportedLanding } from './support/landing';

const phone = { x: 173, y: 503, w: 390, h: 641, top: 69, bottom: 596, zoom: 1 };
const wide = { x: 398, y: 243, w: 844, h: 325, top: 55, bottom: 292, zoom: 1 };
const feet = [...WORLDS.map((w) => w.id), ...WILD_FEET];

void test('every heavy shoe accelerates through the dive and compresses on the first frozen pose', () => {
  for (const shot of [phone, wide]) {
    for (const id of feet) {
      const pose = (
        age: number,
        since?: number,
        reduced = false,
        heavy = true,
      ) => bootPose(shot, age, STOMP_WINDUP, since, 1, reduced, id, heavy);
      let speed = 0;
      let last = pose(0.18).offset;
      for (const at of [0.21, 0.24, 0.27, STOMP_WINDUP]) {
        const now = pose(at).offset;
        assert.ok(now < 0 && now - last > speed, id);
        speed = now - last;
        last = now;
      }
      const dive = pose(STOMP_WINDUP);
      const hit = pose(0.31, 0);
      const released = pose(0.41, 0.1);
      const archive = pose(0.31, 0, false, false);
      assert.ok(dive.height > hit.height * 1.67, id);
      assert.ok(hit.width > archive.width * 1.18, id);
      assert.ok(hit.width < shot.w, id);
      assert.ok(hit.height < released.height && hit.width > released.width, id);
      assert.equal(hit.offset, 0, id);
      assert.equal(pose(1.15, 0.84).offset, 0, id);
      assert.deepEqual(pose(0.31, 0, true), pose(0.41, 0.1, true, false));
    }
  }
});

function theatre(t: TestContext) {
  const bank = Object.fromEntries(
    [
      'stomp-farm',
      'bloodCrown',
      'clot',
      'droplet',
      'bloodshot',
      'flatButtercup',
      'splat',
      'henPilot',
      'ink-syrup2',
      'pastry',
      'donut',
    ].map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  const finish = new BigFinish(bank);
  t.after(() => {
    finish.view.destroy({ children: true });
    for (const texture of Object.values(bank)) texture.destroy(false);
  });
  Object.defineProperties(finish.award, {
    width: { get: () => 138 },
    height: { get: () => 35 },
  });
  const layer = (name: string) =>
    finish.view.getChildByLabel(name) ?? assert.fail(name);
  const rear = layer('blood-wave');
  const near = layer('castaway');
  const spill = layer('runoff');
  const shoe = layer('foot-stage');
  const draw = (
    frame: CrashFrame,
    time: number,
    gentle = false,
    reduced = false,
    depth = 1,
  ) => {
    finish.draw(
      phone,
      'farm',
      { ...frame, time: frame.time + time },
      reduced,
      depth,
      gentle,
    );
    return [rear.visible, near.visible, spill.visible].filter(Boolean).length;
  };
  return { finish, draw, rear, near, spill, shoe };
}

function mesh(view: Container) {
  const child = view.children[0];
  if (!(child instanceof BoundSkin)) assert.fail('Missing pressure sheet');
  return child;
}

// A crest or a long drip can grow several times faster than its base.
// Check every drawn triangle at the actual solver sampling interval.
function intact(body: BoundSkin) {
  const { positions, indices } = body.geometry;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 2 * (indices[i] ?? -1);
    const b = 2 * (indices[i + 1] ?? -1);
    const c = 2 * (indices[i + 2] ?? -1);
    const x = positions[a] ?? NaN;
    const y = positions[a + 1] ?? NaN;
    const left = ((positions[b] ?? NaN) - x) * ((positions[c + 1] ?? NaN) - y);
    const right = ((positions[c] ?? NaN) - x) * ((positions[b + 1] ?? NaN) - y);
    assert.ok(left - right < -1e-6, body.label + ' folded at ' + i);
  }
}

function foreground(view: Container) {
  return view.children
    .filter((p) => p.visible && p instanceof Sprite)
    .map((p) => [p.x, p.y, p.width, p.height, p.rotation, p.alpha]);
}

function looseGear(finish: BigFinish) {
  return finish.view
    .getChildrenByLabel('loose-gear')
    .filter((layer) => layer.visible)
    .flatMap((layer) => layer.children)
    .flatMap((actor) =>
      actor.visible && actor instanceof Sprite ? [actor.texture.label] : [],
    );
}

void test('the boss clears the caption and Gentle launches flying pastries over the same sole', async (t) => {
  await initPhysics();
  const { frame } = supportedLanding(11);
  const { draw, finish, rear, shoe } = theatre(t);
  finish.draw(
    phone,
    'farm',
    { ...frame, time: frame.time + 0.23 },
    false,
    0.34,
    false,
    'pilot',
  );
  assert.equal(rear.visible, true);
  assert.ok(looseGear(finish).includes('henPilot'));
  assert.equal(finish.injury.visible, false);
  assert.equal(finish.award.visible, false);
  assert.equal(draw(frame, 0, true), 0);
  const icing = new Set(looseGear(finish));
  assert.deepEqual(icing, new Set(['ink-syrup2', 'pastry', 'donut']));
  assert.equal(shoe.y, phone.y);
  assert.equal(draw(frame, 0.84, true), 0);
  assert.deepEqual(new Set(looseGear(finish)), new Set(['ink-syrup2']));
  assert.equal(draw(frame, 0.84, true, true), 0);
  assert.deepEqual(looseGear(finish), []);
});

void test('a supported strike throws two pressure fronts, runs down the glass and relaunches on the toe', async (t) => {
  await initPhysics();
  const { frame } = supportedLanding(11);
  const { draw, rear, near, spill, shoe } = theatre(t);
  assert.equal(draw(frame, 0), 3);
  const wave = mesh(rear);
  const tide = mesh(spill);
  const start = wave.geometry.positions.slice();
  assert.ok(wave.visible && Math.abs(wave.scale.x) > phone.w);
  assert.equal(shoe.y, phone.y);
  assert.equal(wave.x, shoe.x);
  assert.equal(wave.y, shoe.y);
  assert.equal(foreground(near).length, 2);
  draw(frame, 0.21);
  const lens = foreground(near);
  const settled = tide.geometry.positions.slice();
  const actors = new Set<Container>();
  for (let i = 0; i <= 126; i++) {
    draw(frame, i / 120);
    if (wave.visible) intact(wave);
    intact(tide);
    for (const actor of near.children) actors.add(actor);
    const drops = rear.children[1] ?? assert.fail('Missing droplets');
    for (const actor of drops.children) actors.add(actor);
    assert.ok(actors.size <= 24);
  }
  draw(frame, 0.467);
  assert.equal(wave.visible, false);
  assert.notDeepEqual(tide.geometry.positions, settled);
  draw(frame, 0.84);
  assert.equal(wave.visible, true);
  assert.notDeepEqual(wave.geometry.positions, start);
  assert.equal(shoe.y, phone.y);
  draw(frame, 0.21);
  assert.deepEqual(foreground(near), lens);
  assert.deepEqual(tide.geometry.positions, settled);
  draw(frame, 0);
  assert.deepEqual(wave.geometry.positions, start);
});

void test('no ink carries into an archive, reduced motion, Gentle or an unsupported cue', async (t) => {
  await initPhysics();
  const { frame, state } = supportedLanding(11);
  const { draw, finish, shoe } = theatre(t);
  assert.equal(draw(frame, 0, false, false, 0.34), 3);
  assert.equal(draw(frame, 0, true), 0);
  assert.equal(draw(frame, 0, false, true), 0);
  assert.equal(draw(frame, 0.184), 3);
  assert.equal(draw({ ...frame, carnage: undefined }, 0.071), 0);
  assert.equal(draw(frame, 1.13), 0);
  assert.equal(draw(supportedLanding(10).frame, 0), 0);
  if (!frame.show) assert.fail('Missing boot booking');
  const missed: CrashFrame = {
    ...frame,
    jumpMiss: 'early',
    focusY: -33,
    show: { ...frame.show, rolling: undefined },
  };
  for (const contentVersion of [11, 10]) {
    const shot = stompShot(phone, { ...state, contentVersion, wreck: missed });
    finish.draw(shot, 'farm', missed, false, 0.34);
    assert.equal(
      finish.view.getChildByLabel('runoff')?.visible,
      contentVersion === 11,
    );
    if (contentVersion === 11) assert.equal(shoe.y, phone.y + 33);
  }
});
