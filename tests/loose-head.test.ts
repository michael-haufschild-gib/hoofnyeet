import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier2d-compat';
import { initPhysics, CrashWorld } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import { STEP } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop } from './support/landing';

const drive = { version: 10, quality: 1, speed: 810 };
function offset(w: CrashWorld) {
  const a = w.head.translation();
  const b = w.focus.translation();
  return { x: (a.x - b.x) * SCALE, y: (a.y - b.y) * SCALE };
}

void test('one detached face keeps up through repeated thrust, bumps and the final pile', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(drive);
  t.after(() => w.dispose());
  const moves = t.mock.method(w.head, 'setTranslation');
  let frames = 0;
  let nearby = 0;
  let separate = 0;
  let upright = 0;
  let high = 0;
  let low = 0;
  for (let i = 0; i < 24 / STEP; i++) {
    // Simultaneous presses alternate which finger lands first. Small
    // jolts shake the driver independently between accepted actions.
    if (i % 23 === 1) {
      const bounce = i % 46 === 1;
      w.action(bounce ? 'primary' : 'secondary');
      w.action(bounce ? 'secondary' : 'primary');
    }
    if (i % 7 === 1 && w.elapsed < 8) {
      const v = w.torso.linvel();
      w.torso.setLinvel({ x: v.x + 0.6, y: v.y - 0.24 }, true);
    }
    w.step(STEP);
    if (i % 4) continue;
    if (w.snapshot().settled) break;
    if (w.elapsed < 1.25) continue;
    frames++;
    const { x, y } = offset(w);
    const range = Math.hypot(x, y);
    if (range < 230 && Math.abs(x) < 126) nearby++;
    if (range > 75) separate++;
    if (Math.abs(w.head.rotation()) < 1.1) upright++;
    high = Math.min(high, y);
    low = Math.max(low, y);
  }
  const end = w.snapshot();
  assert.equal(end.settled, true);
  assert.equal(end.focusId, w.torso.handle);
  assert.equal(end.headId, w.head.handle);
  assert.equal(end.show?.bounces, 10);
  assert.ok((end.show?.bank?.boosts?.length ?? 0) >= 2);
  assert.ok(end.show?.stomp?.strike);
  assert.ok(end.focusX - w.origin > 6000);
  assert.equal(moves.mock.callCount(), 0);
  assert.equal(w.connectedBodies().has(w.head.handle), false);
  assert.ok(nearby > frames * 0.95, `${nearby}/${frames} within shot`);
  assert.ok(separate > frames * 0.78, 'a severed head needs daylight under it');
  assert.ok(upright > frames * 0.55, 'let the face read between flips');
  assert.ok(low - high > 80, 'a moving neck should stretch and snap');
});

void test('a returning face cannot steal a fuse, a possessed head can light it', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(drive);
  t.after(() => w.dispose());
  w.disassemble();
  const mask = w.head.collider(0).collisionGroups();
  w.torso.setTranslation({ x: 98, y: -5 }, true);
  w.head.setTranslation({ x: 100, y: -7 }, true);
  const stray = w.spawn('tnt', 4000, -280, 54, 54);
  w.step(STEP);
  assert.equal(stray.scored, false);
  assert.equal(stray.detonateAt, undefined);
  w.retire(stray);
  const at = w.head.translation();
  w.possess(w.head);
  w.head.setLinvel({ x: 24, y: -5 }, true);
  const bomb = w.spawn('tnt', at.x * SCALE + 19, at.y * SCALE, 54, 54);
  w.step(STEP);
  assert.equal(w.head.collider(0).collisionGroups(), mask);
  assert.equal(w.focus.handle, w.head.handle);
  assert.equal(bomb.scored, true);
  assert.ok((bomb.detonateAt ?? 0) > w.elapsed);
});

void test('a lit borrowed body hands the reins back without teleporting or reversing', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({ ...drive, ability: 'ghost' });
  t.after(() => w.dispose());
  until(w, 1.55);
  const move = t.mock.method(w.head, 'setTranslation');
  const at = w.focus.translation();
  const shell = w.spawn('tnt', at.x * SCALE + 100, -145, 55, 55);
  shell.activated = true;
  shell.detonateAt = w.elapsed + 0.16;
  w.possess(shell.body);
  shell.body.setLinvel({ x: 26, y: -1 }, true);
  w.action('primary');
  let before = 0;
  while (w.focus === shell.body && w.elapsed < 2) {
    before = w.focus.translation().x;
    w.step(STEP);
  }
  assert.equal(w.focus, w.head);
  assert.equal(w.pieces.has(shell.body.handle), false);
  assert.equal(move.mock.callCount(), 0);
  assert.ok(w.head.translation().x >= before - 0.25);
  assert.ok(w.head.linvel().x > 0);
  const start = w.head.translation().x;
  until(w, 2.1);
  assert.ok(w.focus.translation().x > start + 1);
});

void test('eject and archived runs retain ordinary head collisions and possession', async (t) => {
  await initPhysics();
  for (const version of [7, 8, 9, 10]) {
    const { wreck: w } = drop({
      ...drive,
      version,
      ability: version === 10 ? 'eject' : 'spring',
    });
    t.after(() => w.dispose());
    until(w, 2.15);
    assert.equal(w.focus, version === 10 ? w.head : w.torso);
    const firstProp = w.spawn('bone', 3500, -500, 40, 40);
    const head = w.head.collider(0).collisionGroups();
    const bone = firstProp.body.collider(0).collisionGroups();
    assert.ok((head & (bone >>> 16)) !== 0 && (bone & (head >>> 16)) !== 0);
  }
});

void test('bounce, boost and a sudden jam give the head three distinct jolts', async (t) => {
  await initPhysics();
  const run = () => {
    const { wreck: w } = drop(drive);
    t.after(() => w.dispose());
    until(w, 1.55);
    return w;
  };
  const idle = run(),
    skip = run(),
    dash = run();
  skip.action('primary');
  dash.action('primary');
  until(idle, 1.61);
  until(skip, 1.61);
  assert.equal(skip.snapshot().show?.bounces, 1);
  assert.ok(skip.head.linvel().y < idle.head.linvel().y - 4);
  assert.ok(Math.abs(skip.head.angvel() - idle.head.angvel()) > 3);
  until(skip, 1.8);
  until(dash, 1.8);
  dash.action('secondary');
  assert.equal(dash.snapshot().show?.bank?.boosts?.length, 1);
  // Check the launch impulse before any scenery has a chance to catch
  // the ribs. A later collision should reverse that relative motion.
  skip.step(STEP);
  dash.step(STEP);
  const lag = (w: CrashWorld) => w.head.linvel().x - w.focus.linvel().x;
  assert.ok(
    lag(dash) < lag(skip) - 24,
    'boost should yank head backwards relative to driver',
  );
  // The jaw kicks first. The paid motor now builds over several frames,
  // so the head crosses ordinary road speed as the ribs accelerate.
  assert.ok(dash.focus.linvel().x < 40, 'no instant jump to full thrust');
  until(dash, 1.91);
  assert.ok(dash.head.linvel().x > 32, 'head moves along with paid dash');
  const at = dash.focus.translation();
  const wall = dash.spawn('cube', at.x * SCALE + 163, at.y * SCALE, 185, 185);
  wall.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  const before = offset(dash).x;
  let ahead = 0;
  for (let i = 0; i < 24; i++) {
    dash.step(STEP);
    ahead = Math.max(ahead, offset(dash).x);
  }
  assert.ok(ahead > before + 30, 'when the ribs stop, the face overtakes them');
});

void test('the loose head still hits the floor, the rubber perk bounces harder', async (t) => {
  await initPhysics();
  function rebound(passives: string[]) {
    const { wreck: w } = drop({ ...drive, passives });
    t.after(() => w.dispose());
    w.disassemble();
    w.step(STEP);
    // Same hull and incidence. A spinning jaw often strikes twice.
    w.head.setTranslation({ x: 90, y: -1.05 }, true);
    w.head.setRotation(0, true);
    w.head.setAngvel(0, true);
    w.head.setLinvel({ x: 0, y: 16 }, true);
    let peak = 0;
    for (let i = 0; i < 12; i++) {
      w.world.step();
      assert.ok(w.head.translation().y < -0.5, 'fell through the ground');
      peak = Math.max(peak, -w.head.linvel().y);
    }
    const strand = w
      .snapshot()
      .carnage?.attachments.find((link) => link.to === w.head.handle);
    assert.equal(strand?.elastic, passives.includes('rubber'));
    return peak;
  }
  const plain = rebound([]);
  const rubber = rebound(['rubber']);
  assert.ok(plain > 0);
  assert.ok(rubber > plain + 1);
});

void test('the final crown cannot pin a face while its soul drives the wreck', async (t) => {
  await initPhysics();
  const { state, wreck: w } = drop(drive);
  t.after(() => w.dispose());
  state.landing = 'dignified';
  let samples = 0;
  let close = 0;
  for (let i = 0; i < 13 / STEP; i++) {
    if (i % 23 === 1) w.action(i % 46 === 1 ? 'primary' : 'secondary');
    w.step(STEP);
    if (w.elapsed < 4.3) continue;
    samples++;
    if (Math.abs(offset(w).x) < 95) close++;
  }
  const crown = [...w.pieces.values()].find(
    (p) => p.horse && p.part === 'crown',
  );
  if (!crown) assert.fail('The coronation never happened');
  const a = crown.body.translation(),
    b = w.head.translation();
  assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) * SCALE - 47) < 4);
  assert.equal(
    crown.body.collider(0).collisionGroups(),
    w.head.collider(0).collisionGroups(),
  );
  assert.equal(w.pieces.get(w.focus.handle)?.part, 'ghost-head');
  assert.ok(close > samples * 0.94, `${close}/${samples} crowned head nearby`);
});

void test('a paid motor against a fence cannot drag the face miles downtrack', async (t) => {
  await initPhysics();
  const setup = drop({
    version: 10,
    seed: 231891,
    world: 'gut',
    ability: 'frog',
    quality: 0.6,
    speed: 450,
  });
  setup.wreck.dispose();
  const s = setup.state;
  s.landing = 'fence';
  s.boss = true;
  s.disaster = 2;
  const w = new CrashWorld(s);
  t.after(() => w.dispose());
  let longest = 0,
    gap = 0;
  for (let i = 0; i < 24 / STEP; i++) {
    if (i % 36 === 0) w.action(i % 72 === 0 ? 'primary' : 'secondary');
    w.step(STEP);
    if (i % 8) continue;
    if (w.snapshot().settled) break;
    gap = Math.abs(offset(w).x) > 160 ? gap + 8 : 0;
    longest = Math.max(longest, gap);
  }
  const end = w.snapshot();
  assert.equal(end.settled, true);
  assert.equal(end.show?.bounces, 10);
  assert.equal(end.bossHits, 3);
  assert.ok(end.show?.stomp?.strike);
  assert.ok(longest * STEP < 0.25, `Face lost for ${longest * STEP} seconds`);
});

void test('landscape reserves clearance without pumping the lens as the face tumbles', async (t) => {
  await initPhysics();
  const { frameGame } = await import('../lib/game/camera');
  const { state: s, wreck: w } = drop(drive);
  t.after(() => w.dispose());
  w.disassemble();
  const shot = w.snapshot();
  s.wreck = shot;
  const head = shot.bodies.find((b) => b.id === shot.headId);
  if (!head) assert.fail('missing head');
  const camera = (width: number, height: number) =>
    frameGame(s, width, height, null, 1 / 60, false, 39, 64);
  shot.velocityY = 0;
  const original = camera(915, 310);
  head.y = shot.focusY - 142;
  const up = camera(915, 310);
  assert.equal(original.zoom, up.zoom);
  assert.equal(original.x, up.x);
  assert.ok(up.ground + (head.y - 36) * up.zoom >= up.safeTop);
  const phone = camera(390, 740);
  s.contentVersion = 9;
  assert.deepEqual(camera(390, 740), phone);
  assert.ok(camera(915, 310).zoom > up.zoom);
});

void test('a low wallop slaps the loose jaw into real dirt before the strand snaps back', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({ ...drive, ability: 'honk' });
  t.after(() => w.dispose());
  w.disassemble();
  const wall = w.spawn('cube', 13600 + 165, -60, 156, 180);
  wall.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  w.torso.setTranslation({ x: 340, y: -1 }, true);
  w.head.setTranslation({ x: 340.3, y: -3.6 }, true);
  for (const body of [w.torso, w.head]) body.setLinvel({ x: 24, y: 0 }, true);
  let struck = false;
  let back = false;
  const face = w.head.collider(0);
  for (let i = 0; i < 66; i++) {
    w.step(STEP);
    w.world.contactPairsWith(face, (other) => {
      if (!other.parent()?.isFixed() || other === wall.body.collider(0)) return;
      w.world.contactPair(face, other, (m) => {
        if (m.numSolverContacts()) struck = true;
      });
    });
    if (struck && offset(w).y < -70) back = true;
  }
  assert.equal(struck, true, 'there was no jaw impact');
  assert.equal(back, true, 'head was left on the floor');
  assert.equal(w.focus, w.torso);
});

void test('ghost drivers pull the severed strand without moving old footage or stealing legs', async (t) => {
  await initPhysics();
  for (const version of [9, 10]) {
    const { wreck: w } = drop({ ...drive, version, ability: 'ghost' });
    t.after(() => w.dispose());
    until(w, 1.1);
    const suit = w.focus;
    assert.notEqual(suit, w.torso);
    assert.notEqual(suit, w.head);
    const links = w.snapshot().carnage?.attachments;
    if (!links) assert.fail('missing anatomy');
    const old = structuredClone(links);
    const head = links.find((item) => item.to === w.head.handle);
    assert.equal(head?.from, version === 10 ? suit.handle : w.torso.handle);
    assert.ok(
      links.every((link) => link === head || link.from === w.torso.handle),
    );
    w.possess(w.head);
    w.step(STEP);
    const controlled = w.snapshot().carnage?.attachments;
    assert.equal(
      controlled?.find((item) => item.to === w.head.handle)?.from,
      w.torso.handle,
    );
    assert.deepEqual(links, old);
  }
});
