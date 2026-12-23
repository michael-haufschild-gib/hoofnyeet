import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import RAPIER from '@dimforge/rapier2d-compat';
import { Runout } from '../lib/game/crash/encores/roll';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { SCALE } from '../lib/game/crash/stage';
import { sceneRate, applyImpactFreeze } from '../lib/game/data/motion-clock';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { emptyRoad } from './support/road';

const current = {
  version: 11,
  quality: 1,
  speed: 308,
  impact: { vx: 1190, vy: 314, disaster: 2 },
};

void test('the launch, descent, first skid and last rolling contact all run on one clock', async (t) => {
  await initPhysics();
  const { state, wreck } = drop(current);
  t.after(() => wreck.dispose());
  state.phase = 'flight';
  const rate = sceneRate(state);
  for (const [time, y, vy] of [
    [0.8, -160, -50],
    [3, -240, 26],
    [6, -25, 211],
    [6.2, 0, 225],
  ] as const) {
    Object.assign(state, { phaseTime: time, y, vy });
    assert.equal(sceneRate(state), rate);
  }
  state.phase = 'landing';
  state.wreck = wreck.snapshot();
  for (const age of [0, 0.08, 0.42, 1.5, 4, 10]) {
    state.phaseTime = age;
    assert.equal(sceneRate(state), rate);
    applyImpactFreeze(state, 0.07);
    assert.equal(state.hitStop, 0);
  }
  assert.equal((rate * 120) % 60, 0);
});

void test('all six opening powers land on the actual trajectory before their own recoil', async (t) => {
  await initPhysics();
  for (const ability of [
    'spring',
    'ghost',
    'honk',
    'eject',
    'blackhole',
    'dynamite',
  ] as const) {
    const { state, wreck } = drop({ ...current, ability });
    t.after(() => wreck.dispose());
    const body = wreck.focus;
    assert.equal(body.handle, wreck.torso.handle, ability);
    const v = body.linvel();
    assert.ok(Math.abs(v.x * SCALE - state.vx) < 0.02, ability + ' vx ' + v.x);
    assert.ok(Math.abs(v.y * SCALE - state.vy) < 0.02, ability + ' vy ' + v.y);
  }
});

void test('the horse that stops at a wall cannot kick itself back up or start travelling again', async (t) => {
  await initPhysics();
  emptyRoad(t);
  const { wreck: w } = drop({ ...current, ability: 'honk', catches: 0 });
  t.after(() => w.dispose());
  const lead = w.torso;
  // An isolated level surface well outside the cast. No props touch the rib cage.
  w.disassemble();
  for (let i = 0; i < 32; i++) w.step(STEP);
  lead.setTranslation({ x: 560, y: -1.6 }, true);
  lead.setLinvel({ x: 0, y: 0 }, true);
  lead.setAngvel(0, true);
  lead.lockRotations(true, true);
  let drift = 0,
    hop = 0;
  for (let i = 0; i < 96; i++) {
    w.step(STEP);
    drift = Math.max(drift, Math.abs(lead.translation().x - 560));
    hop = Math.max(hop, -lead.linvel().y);
  }
  assert.ok(drift < 0.2 && hop < 2, 'drift ' + drift + ' hop ' + hop);
});

void test('a rolling wreck can reverse into the scenery without being towed for another ten seconds', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    ...current,
    ability: 'ghost',
    world: 'aviary',
    catches: 0,
    impact: { vx: 730, vy: 250, disaster: 2 },
  });
  t.after(() => wreck.dispose());
  let peak = -Infinity,
    last = 0;
  while (wreck.elapsed < 9) {
    const frame = wreck.snapshot();
    if (frame.show?.stomp) {
      assert.ok(
        frame.time - last < 2.5,
        'retreated for ' + (frame.time - last),
      );
      assert.equal(frame.show.bank?.state, 'bust');
      return;
    }
    if (frame.focusX > peak + 25) {
      peak = frame.focusX;
      last = frame.time;
    }
    wreck.step(STEP);
  }
  assert.fail('kept rolling');
});

void test('a turning pony does not wrench its joints straight on the first physics tick', async (t) => {
  await initPhysics();
  const { state, wreck } = drop(current);
  wreck.dispose();
  for (const spin of [-7.6, 4.7]) {
    state.impactRotation = -1.25;
    state.impactSpin = spin;
    const tumble = new CrashWorld(state);
    t.after(() => tumble.dispose());
    const root = tumble.torso.translation();
    const v = tumble.torso.linvel();
    let checked = 0;
    for (const p of tumble.pieces.values()) {
      if (!p.horse) continue;
      const q = p.body.translation(),
        u = p.body.linvel();
      assert.ok(
        Math.abs(u.x - v.x + spin * (q.y - root.y)) < 1e-4,
        p.part + ' x',
      );
      assert.ok(
        Math.abs(u.y - v.y - spin * (q.x - root.x)) < 1e-4,
        p.part + ' y',
      );
      assert.ok(Math.abs(p.body.angvel() - spin) < 1e-4);
      checked++;
    }
    assert.equal(checked, 7);
  }
});

void test('the loose jaw carries its own spin and momentum when a rib suddenly checks', async (t) => {
  await initPhysics();
  const { wreck } = drop({ ...current, ability: 'honk', catches: 0 });
  t.after(() => wreck.dispose());
  wreck.disassemble();
  for (let i = 0; i < 20; i++) wreck.step(STEP);
  const root = wreck.torso,
    head = wreck.head;
  root.setTranslation({ x: 601, y: -14 }, true);
  root.setLinvel({ x: 21, y: 7 }, true);
  head.setTranslation({ x: 602, y: -16 }, true);
  head.setLinvel({ x: 19, y: 5 }, true);
  head.setRotation(3.11, true);
  head.setAngvel(6, true);
  wreck.step(STEP);
  root.setLinvel({ x: 1, y: 0 }, true);
  const before = head.linvel(),
    spin = head.angvel();
  wreck.step(STEP);
  const after = head.linvel();
  assert.ok(
    spin > 4.5 && Math.abs(head.angvel() - spin) < 2,
    'spin ' + spin + ' → ' + head.angvel(),
  );
  assert.ok(
    Math.abs(after.y - before.y) < 5 && Math.abs(after.x - before.x) < 6,
    JSON.stringify({ before, after }),
  );
});

async function unbroken(t: TestContext) {
  await initPhysics();
  const { wreck } = drop(current);
  t.after(() => wreck.dispose());
  return wreck;
}

void test('two air kicks can bend a falling arc without resetting it to the same launch speed', async (t) => {
  const wreck = await unbroken(t);
  const p = wreck.focus;
  p.setTranslation({ x: 35, y: -8 }, true);
  p.setLinvel({ x: 12, y: 10 }, true);
  wreck.propel(9, 14, 25);
  const once = p.linvel();
  wreck.propel(9, 14, 25);
  const twice = p.linvel();
  assert.ok(once.y < 10 && twice.y > 0 && twice.y < once.y);
  assert.ok(once.x > 12 && twice.x > once.x);
  p.setTranslation({ x: 35, y: -1.01 }, true);
  wreck.propel(9, 14, 25);
  assert.ok(p.linvel().y < -10);
});

void test('flying guts leave the actual impact together with the moving body', async (t) => {
  const wreck = await unbroken(t);
  const p = wreck.focus;
  p.setTranslation({ x: 32, y: -5.5 }, true);
  p.setLinvel({ x: 21, y: -3 }, true);
  wreck.disassemble();
  const gut = [...wreck.pieces.values()].filter((x) => x.part === 'jam');
  assert.equal(gut.length, 5);
  const seen = new Set<number>();
  for (const piece of gut) {
    const at = piece.body.translation();
    assert.ok(Math.hypot(at.x - 32, at.y + 5.5) < 2);
    assert.ok(piece.body.linvel().x > 5);
    seen.add(at.x);
  }
  assert.equal(seen.size, gut.length);
});

void test('entering an empty ghost shell carries the airborne launch into its second body', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({
    ...current,
    ability: 'ghost',
    world: 'aviary',
    catches: 0,
    impact: { vx: 730, vy: 250, disaster: 2 },
  });
  t.after(() => w.dispose());
  while (w.elapsed < 0.12) w.step(STEP);
  const before = w.focus.linvel();
  assert.equal(w.focus, w.torso);
  assert.ok(before.x > 12 && before.y < -6);
  for (let i = 0; i < 3 && w.focus === w.torso; i++) w.step(STEP);
  assert.equal(w.pieces.get(w.focus.handle)?.part, 'ghost');
  const after = w.focus.linvel();
  assert.ok(after.x > before.x * 0.9 && after.y < before.y * 0.8);
});

void test('the idle boot waits for support through the whole pile when falling props touch at the apex', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(current);
  t.after(() => w.dispose());
  const rest = new Runout(),
    body = w.focus;
  w.clearJoints();
  body.setTranslation({ x: 550, y: -12 }, true);
  body.setRotation(0, true);
  body.setLinvel({ x: 0, y: 0 }, true);
  body.lockRotations(true, true);
  const chest = body.collider(0);
  const bottom = Math.max(...chest.vertices().filter((_, i) => i % 2 === 1));
  const y = -12 + bottom + 0.99;
  const prop = w.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(550, y),
  );
  const slab = w.world.createCollider(RAPIER.ColliderDesc.cuboid(4, 1), prop);
  w.elapsed = 2;
  rest.idle(w, quiet);
  w.world.step();
  let touching = false;
  w.world.contactPair(chest, slab, (m) => {
    if (m.numSolverContacts()) touching = true;
  });
  assert.equal(touching, true);
  w.elapsed = 2.5;
  assert.equal(rest.idle(w, quiet), false);
  // The rider still touches only the loose slab. Now a solid shelf
  // supports the other side, so the idle finish is allowed.
  const shelf = w.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(550, y + 1.98),
  );
  w.world.createCollider(RAPIER.ColliderDesc.cuboid(4, 1), shelf);
  w.world.step();
  w.elapsed += STEP;
  assert.equal(rest.idle(w, quiet), true);
});
