import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Graphics, Sprite, Texture } from 'pixi.js';
import { Headwear } from '../lib/game/art/headwear';
import type { BodyPose, CrashFrame } from '../lib/game/catalogue/wreck';
import { recordPerkEvent } from '../lib/game/effects/motion/perk-motion';
import { PerkEffects } from '../lib/game/effects/perk-effects';
import { createGame, type GameState } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import { poseSubject } from '../lib/game/renderer/camera-stage';
import {
  buildActors,
  buildEquipment,
  buildSceneGraph,
} from '../lib/game/renderer/scene-build';
import { stormShot } from '../lib/game/weather/framing';
import { Windfall } from '../lib/game/weather/windfall';
import { withMediumPrecision } from './support/medium-precision';

function wreck(): CrashFrame {
  return {
    bodies: [],
    time: 0.08,
    kicks: 0,
    abilityReady: false,
    abilityAge: 0,
    focusX: 245,
    focusY: -35,
    havoc: 0,
    bossHits: 0,
    caption: '',
    synergy: '',
  };
}

function stage(t: TestContext) {
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  for (const key of [
    'head',
    'surprisedHead',
    'torso',
    'tail',
    'straightLeg',
    'wing-left',
    'wing-right',
    'jetpack',
    'tnt',
    'magnetic-horseshoe',
    'ghost-portal-ring',
    'moustache',
    'bowler',
    'frog',
    'herring',
  ])
    r.textures[key] = Texture.WHITE;
  const perks = (r.perkEffects = withMediumPrecision(
    () => new PerkEffects(Texture.WHITE),
  ));
  r.headwear = new Headwear(r.textures);
  buildSceneGraph(r);
  buildActors(r);
  buildEquipment(r);
  r.pony.addChild(r.headwear.view);
  r.world.addChild(perks.behind);
  t.after(() => {
    r.headwear.dispose();
    perks.dispose();
    r.app.stage.destroy({ children: true });
  });
  const s = createGame();
  s.phase = 'flight';
  s.equipment = ['beans', 'spikes', 'magnet', 'rocket'];
  s.rotation = 0.23;
  s.time = 3;
  s.x = 187;
  s.y = -138;
  function paint() {
    const hidden = !!s.wreck;
    const now = s.sceneTime ?? s.time;
    const rig = poseSubject(r, s, now, hidden, false, s.x);
    const jet = r.gear.jetpack;
    if (!jet) assert.fail('Missing jetpack');
    perks.update(s, now, r.pony, r.zoom, r.reduced, 1, jet);
    return rig;
  }
  function land(phase: GameState['phase'] = 'landing') {
    s.phase = phase;
    s.wreck = wreck();
    s.rotation = -1.6;
    s.x = 260;
    s.time = 3.23;
  }
  return { r, s, perks, land, paint };
}

void test('the magnetic shoe sits on the tucked foreleg without stamping over the eyes', (t) => {
  const { r, paint } = stage(t);
  paint();
  const { head, frontLeg2 } = r.ponyParts;
  const shoe = r.gear['magnetic-horseshoe'];
  assert.ok(head && frontLeg2 && shoe?.visible);
  const depth = r.pony.getChildIndex(shoe);
  assert.ok(r.pony.getChildIndex(frontLeg2) < depth);
  assert.ok(depth < r.pony.getChildIndex(head));
});

void test('Ghost Shift keeps every limb and accessory in front of the spinning portal', (t) => {
  const { r, s, paint } = stage(t);
  const ring = r.gear['ghost-portal-ring'];
  if (!ring) assert.fail('Missing ghost portal');
  const count = r.pony.children.length;
  s.equipment = ['ghostly', 'wings', 'magnet', 'ghost'];
  s.ability = 'ghost';
  r.textures['party-cone'] = Texture.WHITE;
  r.outfit.hat = 'party';
  for (const phase of ['runup', 'approach', 'compression', 'flight'] as const) {
    s.phase = phase;
    s.time += 0.39;
    s.rotation += 1.2;
    paint();
    assert.equal(ring.visible, true);
    assert.equal(ring.alpha, 1);
    assert.ok(ring.width >= 174 && ring.height >= 185);
    assert.ok(Math.abs(ring.rotation - s.time * 0.4) < 0.0001);
    const z = r.pony.getChildIndex(ring);
    for (const part of Object.values(r.ponyParts)) {
      assert.ok(z < r.pony.getChildIndex(part), 'portal covers a limb');
      assert.equal(part.alpha, 1);
    }
    const accessories: Sprite[] = Object.values(r.gear).filter(
      (p) => p.visible && p !== ring,
    );
    assert.equal(accessories.length, 3);
    assert.ok(
      r.headwear.view.children.some((p) => p.visible && p.label === 'party'),
    );
    for (const item of [...accessories, r.headwear.view]) {
      assert.equal(item.visible, true);
      assert.ok(z < r.pony.getChildIndex(item));
      assert.equal(item.alpha, 1);
    }
  }
  r.reduced = true;
  paint();
  assert.equal(ring.visible, true);
  const paused = ring.rotation;
  s.time += 1;
  paint();
  assert.equal(ring.rotation, paused);
  s.equipment = ['ghost'];
  paint();
  assert.equal(ring.visible, false);
  assert.equal(r.pony.children.length, count);
});

void test('a hidden horse skips costume work on live, frozen and replay wrecks then poses the very first frame back', (t) => {
  const { r, s, paint, land } = stage(t);
  const textures = t.mock.method(r, 'ponyTexture');
  const hats = t.mock.method(r.headwear, 'fit');
  const before = paint();
  const order = r.actors.children.slice();
  if (!before) assert.fail('Missing initial flight bounds');
  assert.ok(before.left < before.right);
  assert.ok(textures.mock.callCount() > 0);
  const n = textures.mock.callCount();
  for (const phase of ['landing', 'results', 'replay'] as const) {
    land(phase);
    assert.equal(paint(), undefined);
    assert.equal(r.pony.parent, null);
    s.paused = true;
    assert.equal(paint(), undefined);
    s.paused = false;
  }
  assert.equal(hats.mock.callCount(), 1);
  assert.equal(textures.mock.callCount(), n);
  s.phase = 'flight';
  s.wreck = null;
  s.sceneTime = 3;
  s.x = 187;
  s.rotation = 0.23;
  assert.deepEqual(paint(), before);
  assert.deepEqual(r.actors.children, order);
  assert.equal(hats.mock.callCount(), 2);
  s.phase = 'landing';
  const scripted = paint();
  if (!scripted) assert.fail('Missing scripted landing rig');
  assert.ok(scripted.left < scripted.right);
  assert.equal(hats.mock.callCount(), 3);
});

void test('gear ink stays parked during the wreck while gas drifts and the short-lived jet vanishes', (t) => {
  const { s, perks, paint, land } = stage(t);
  const gear = perks.attached.children[0];
  if (!(gear instanceof Graphics)) assert.fail('Gear layer missing');
  const stroke = t.mock.method(gear, 'stroke');
  perks.event(recordPerkEvent({ kind: 'flap', x: s.x, y: s.y }, s));
  paint();
  const draws = stroke.mock.callCount();
  assert.ok(draws > 0);
  const jet = perks.behind.children.find((c) => c.label === 'jetpack-exhaust');
  if (!jet) assert.fail('Missing plume');
  assert.equal(jet.visible, true);
  land();
  paint();
  const puff = () =>
    perks.behind.children.filter((c) => c instanceof Sprite && c.visible);
  assert.equal(perks.attached.visible, false);
  assert.equal(jet.visible, false);
  assert.equal(puff().length, 6);
  assert.equal(stroke.mock.callCount(), draws);
  s.time = 5.1;
  paint();
  assert.equal(puff().length, 0);
  s.phase = 'flight';
  s.wreck = null;
  paint();
  assert.equal(stroke.mock.callCount(), draws * 2);
  assert.equal(perks.attached.visible, true);
  assert.equal(jet.visible, true);
});

void test('the wind-fed fart jets out hot, cools and reuses the same puff on a normal flap', (t) => {
  const { s, r, paint, perks } = stage(t);
  s.equipment = ['beans', 'tailwind'];
  const emit = () =>
    perks.event(recordPerkEvent({ kind: 'flap', x: s.x, y: s.y }, s));
  const pool = perks.behind.children.filter(
    (part) => part instanceof Sprite && part.label === 'propulsion-puff',
  );
  const cloud = pool[0];
  if (!cloud) assert.fail('Missing bean cloud');
  assert.equal(pool.length, 32);
  paint();
  assert.ok(pool.every((p) => !p.parent));
  emit();
  s.time += 0.05;
  paint();
  assert.ok(cloud.scale.x > cloud.scale.y * 1.3);
  assert.notEqual(cloud.tint, 0xffffff);
  r.reduced = true;
  paint();
  assert.equal(cloud.scale.x, cloud.scale.y);
  assert.equal(cloud.tint, 0xffffff);
  assert.equal(pool.filter((p) => p.visible).length, 1);
  assert.ok(pool.every((p) => p.parent === perks.behind));
  r.reduced = false;
  s.time += 0.38;
  paint();
  assert.equal(cloud.scale.x, cloud.scale.y);
  assert.equal(cloud.tint, 0xffffff);
  assert.equal(pool.filter((p) => p.visible).length, 8);
  assert.deepEqual(perks.behind.children.slice(-33, -1), pool);
  assert.equal(perks.behind.children.at(-1)?.label, 'pocket-weather');
  perks.reset();
  s.equipment = ['beans'];
  emit();
  s.time += 0.05;
  paint();
  assert.equal(cloud.visible, true);
  assert.equal(cloud.tint, 0xffffff);
  assert.equal(cloud.scale.x, cloud.scale.y);
  assert.equal(pool.filter((p) => p.visible).length, 2);
  assert.ok(pool.every((p) => p.parent === perks.behind));
  s.time += 2;
  paint();
  assert.ok(pool.every((p) => !p.parent && !p.visible));
  perks.dispose();
  assert.ok(pool.every((p) => p.destroyed));
});

function prop(id: number, x: number, part = 'piano'): BodyPose {
  return {
    id,
    part,
    x,
    y: -35,
    w: 50,
    h: 60,
    angle: 0,
    alpha: 1,
    tint: 0xffffff,
    boss: false,
  };
}

void test('magnet draws the same nearby arcs in body order and stops walking debris when full', (t) => {
  const { r, s, land, perks, paint } = stage(t);
  land();
  const w = s.wreck;
  if (!w) assert.fail('Wrong phase');
  const arcs = perks.behind.children.find(
    (c) => c.label === 'flight-perk-trails',
  );
  if (!(arcs instanceof Graphics)) assert.fail('Missing trail layer');
  const path = t.mock.method(arcs, 'quadraticCurveTo');
  const hidden = prop(5, 275);
  let reads = 0;
  Object.defineProperty(hidden, 'part', {
    get: () => {
      reads++;
      return 'piano';
    },
  });
  w.bodies = [
    prop(0, 875),
    prop(1, 246, 'bee'),
    prop(2, 260),
    prop(3, 296, 'drum'),
    prop(4, 240, 'helmet'),
    hidden,
  ];
  paint();
  assert.deepEqual(
    path.mock.calls.map((call) => call.arguments[2]),
    [260, 296, 240],
  );
  assert.equal(reads, 0);
  r.reduced = true;
  paint();
  assert.equal(path.mock.callCount(), 4);
  assert.equal(arcs.context.instructions.length, 1);
  w.bodies = [];
  paint();
  assert.equal(arcs.context.instructions.length, 0);
});

void test('seeking straight into a last-second storm keeps the flying bowler on the recorded hinge', (t) => {
  const { r, s, land, paint } = stage(t);
  const props = new Windfall(r.textures);
  r.scene.addChild(props.view);
  const dress = t.mock.method(r.headwear, 'fit');
  const sky = (s.weather = { since: 0, reversal: 4 });
  land('replay');
  s.paused = true;
  function hats(age: number) {
    s.sceneTime = 4 + age;
    paint();
    const shot = stormShot(r, s, sky, s.sceneTime);
    props.draw(shot, r, false);
    return props.view.children
      .filter((p) => p.visible)
      .map((p) => [p.x, p.y, p.rotation]);
  }
  const before = hats(0.21);
  assert.equal(before.length, 2);
  assert.equal(dress.mock.callCount(), 1);
  s.rotation = 1.17;
  assert.notDeepEqual(hats(0.21), before);
  s.rotation = -1.6;
  assert.deepEqual(hats(0.21), before);
  assert.deepEqual(hats(0.28), []);
  assert.equal(dress.mock.callCount(), 3);
});
