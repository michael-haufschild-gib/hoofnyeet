import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier2d-compat';
import { automaticFinish, controlPair } from '../app/arcade/pads';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { sceneRate } from '../lib/game/data/motion-clock';
import { SCALE } from '../lib/game/crash/stage';
import { STEP } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop, underMachine } from './support/landing';
import { emptyRoad } from './support/road';

const launch = { speed: 270, quality: 0.94, version: 10 };

// A narrow slot on a shelf, well above the ground. Use live Rapier contacts
// so that boosts, recoil and jam-clearing kicks all still move the horse.
function trap(w: CrashWorld) {
  const body = w.focus;
  const p = { x: body.translation().x + 7, y: -7 };
  body.setTranslation(p, true);
  body.setRotation(0, true);
  body.setLinvel({ x: 0, y: 0 }, true);
  body.lockRotations(true, true);
  const slot = w.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y),
  );
  const vertices = body.collider(0).vertices();
  const xs = vertices.filter((_, i) => i % 2 === 0);
  const ys = vertices.filter((_, i) => i % 2 === 1);
  // Ten centimetres of clearance on every side of the actual collision hull.
  for (const x of [Math.min(...xs) - 1.1, Math.max(...xs) + 1.1])
    w.world.createCollider(
      RAPIER.ColliderDesc.cuboid(1, 10).setTranslation(x, 0),
      slot,
    );
  for (const y of [Math.min(...ys) - 1.1, Math.max(...ys) + 1.1])
    w.world.createCollider(
      RAPIER.ColliderDesc.cuboid(10, 1).setTranslation(0, y),
      slot,
    );
}

void test('stuck on a shelf with both buttons live spends the pot straight into one boot', async (t) => {
  await initPhysics();
  const { wreck: w, state } = drop({ ...launch, world: 'carnival', seed: 235 });
  t.after(() => w.dispose());
  w.action('primary');
  until(w, 0.25);
  w.action('secondary');
  until(w, 2.5);
  w.action('primary');
  trap(w);
  until(w, 4.33);
  state.wreck = w.snapshot();
  const before = state.wreck.show?.bank;
  const score = state.wreck.havoc;
  assert.ok(before?.pot === 1500 && before.paid === 1500);
  assert.equal(before.state, 'live');
  assert.equal(controlPair(state, false).primary.disabled, false);
  assert.equal(controlPair(state, false).secondary.disabled, false);
  assert.equal(automaticFinish(state), false);
  w.drain();
  until(w, 4.55);
  state.wreck = w.snapshot();
  const show = state.wreck.show;
  assert.ok(
    show?.stomp && show.stomp.at >= 4.42 && show.stomp.at <= 4.52,
    'the horse was stuck for over 1.4 real seconds',
  );
  const boot = show.stomp;
  state.phaseTime = boot.at;
  const stalled = (boot.at - 2.5) / sceneRate(state);
  assert.ok(stalled >= 1.29 && stalled <= 1.38, 'real idle seconds ' + stalled);
  assert.ok(boot.y < -240, 'the horse fell off the shelf');
  assert.equal(show.bank?.closedAt, boot.at);
  assert.equal(show.bank?.state, 'banked');
  assert.equal(show.bank?.shoe?.points, before.pot);
  assert.equal(show.bank?.paid, before.pot + before.paid);
  assert.equal(show.bank?.pot, 0);
  assert.equal(show.bank?.boosts, before.boosts);
  assert.ok(state.wreck.havoc >= score + before.pot);
  assert.equal(automaticFinish(state), true);
  assert.equal(before.state, 'live');
  assert.ok(w.boostUntil < boot.at);
  w.action('primary');
  w.action('secondary');
  assert.equal(w.snapshot().show, show);
  until(w, boot.at + 1.6);
  const end = w.snapshot();
  const strike = end.show?.stomp?.strike;
  assert.ok(strike && strike.y < -180 && strike.at < boot.at + 0.5);
  assert.equal(strike.points, before.pot + before.paid);
  assert.equal(end.show?.bank, show.bank);
  assert.equal(end.settled, true);
  const sounds = w.drain().map((e) => e.sound);
  assert.equal(sounds.filter((s) => s === 'stomp').length, 1);
  assert.equal(sounds.includes('pig-turbo'), false);
});

void test('two taps on the Moon then hands off skip the long wait in the pile', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({ ...launch, world: 'moon', ability: 'dynamite' });
  t.after(() => w.dispose());
  until(w, 10 * STEP);
  w.action('primary');
  until(w, 404 * STEP);
  w.action('primary');
  until(w, 15.48);
  const pile = w.snapshot().show;
  assert.equal(pile?.stomp, undefined);
  assert.equal(pile?.bank?.shoe?.points, 4500);
  until(w, 16.45);
  const boot = w.snapshot().show?.stomp;
  assert.ok(
    boot && boot.at > 15.48 && boot.at <= 16.45,
    'the horse is still waiting under the piano',
  );
  assert.equal(boot.charge.points, 4500);
  until(w, 17.95);
  assert.equal(w.snapshot().settled, true);
  assert.equal(w.snapshot().show?.stomp?.strike?.points, 4500);
});

void test('even a free fart or punch restarts the wait while the motor fights a jam', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({ ...launch, catches: 0 });
  t.after(() => w.dispose());
  until(w, 2.5);
  trap(w);
  until(w, 4.2);
  w.action('secondary');
  assert.equal(w.snapshot().show?.antics?.farts, 1);
  until(w, 5.8);
  assert.equal(w.snapshot().show?.stomp, undefined);
  w.action('primary');
  until(w, 6.1);
  w.action('primary');
  const punch = w.snapshot().show;
  assert.equal(punch?.antics?.punches, 1);
  until(w, 7.91);
  assert.equal(w.snapshot().show?.stomp, undefined);
  until(w, 8.15);
  const boot = w.snapshot().show?.stomp;
  assert.ok(boot && boot.at >= 8.02 && boot.at <= 8.15);
});

void test('pinned bodies in pre-antics replays keep the original curtain', async (t) => {
  await initPhysics();
  for (const version of [7, 8, 9]) {
    const { wreck: w } = drop({ ...launch, version });
    t.after(() => w.dispose());
    until(w, 2.5);
    trap(w);
    until(w, 6);
    assert.equal(w.snapshot().show?.stomp, undefined);
    assert.equal(w.snapshot().settled, false);
  }
});

void test('a slow roll, rise, fall or change of driver all earn a fresh chance', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(launch);
  t.after(() => w.dispose());
  until(w, 2.5);
  const p = { x: 110, y: -5 };
  // Move by a fraction of a pixel per tick. The lead is still travelling
  // even with no horizontal speed, then pauses at the top of its arc.
  w.focus.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  function carry(dx: number, dy: number) {
    for (let i = 0; i < 240; i++) {
      p.x += dx;
      p.y += dy;
      w.focus.setTranslation(p, true);
      w.step(STEP);
    }
    assert.equal(w.snapshot().show?.stomp, undefined);
  }
  carry(0.01, 0);
  carry(0, -0.01);
  until(w, 7.35);
  carry(0, 0.01);
  until(w, 10.2);
  w.head.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  w.head.setTranslation(p, true);
  w.possess(w.head);
  until(w, 12.045);
  assert.equal(w.snapshot().show?.stomp, undefined);
  until(w, 12.24);
  assert.equal(w.snapshot().show?.stomp?.bodyId, w.head.handle);
});

void test('a ghost can still take the wheel until the boot has picked its target', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ ...launch, seed: 719637 });
  wreck.dispose();
  state.landing = 'dignified';
  for (const active of [true, false]) {
    const w = new CrashWorld(state);
    t.after(() => w.dispose());
    until(w, 4.2);
    w.action('primary');
    const driver = w.focus;
    trap(w);
    until(w, 5.9);
    if (active) w.action('secondary');
    until(w, 6.35);
    const boot = w.snapshot().show?.stomp;
    // The scripted handoff is at T6.4, just before impact in the idle run.
    until(w, 6.6);
    if (active) {
      assert.notEqual(w.focus, driver);
      assert.equal(w.snapshot().show?.stomp, undefined);
      continue;
    }
    assert.equal(boot?.bodyId, driver.handle);
    assert.equal(w.focus, driver);
    const hit = w.snapshot().show?.stomp?.strike;
    assert.ok(hit && hit.at >= 6.4 && hit.y < -180);
    assert.equal(hit.points, 1500);
    until(w, 7.55);
    assert.equal(w.snapshot().settled, true);
    assert.equal(w.snapshot().show?.stomp?.strike, hit);
  }
});

void test('when the possessed bomb goes off mid-drop the same boot follows the head', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(launch);
  t.after(() => w.dispose());
  until(w, 2.5);
  w.action('primary');
  const bomb = w.spawn('tnt', w.focus.translation().x * SCALE, -100, 80, 80);
  bomb.detonateAt = 4.56;
  w.possess(bomb.body);
  trap(w);
  until(w, 4.5);
  const first = w.snapshot().show?.stomp;
  const target = bomb.body.handle;
  assert.ok(first && first.bodyId === target);
  until(w, 4.63);
  const next = w.snapshot().show?.stomp;
  assert.equal(w.pieces.has(target), false);
  assert.equal(w.focus, w.head);
  assert.equal(next?.bodyId, w.head.handle);
  assert.equal(first.bodyId, target);
  assert.equal(next?.at, first.at);
  assert.equal(next?.charge, first.charge);
  until(w, 6);
  const frame = w.snapshot();
  assert.equal(frame.show?.stomp?.strike?.points, 1500);
  assert.equal(frame.settled, true);
  assert.equal(w.drain().filter((e) => e.sound === 'stomp').length, 1);
});

void test('automatic kicks against a moving piano cannot keep an idle run alive', async (t) => {
  await initPhysics();
  const { wreck: w } = underMachine();
  t.after(() => w.dispose());
  until(w, 3.55);
  const trapped = w.snapshot();
  assert.equal(trapped.bossHits, 1);
  assert.equal(trapped.show?.stomp, undefined);
  until(w, 4.4);
  const boot = w.snapshot().show?.stomp;
  assert.ok(
    boot && boot.at > 3.55 && boot.at < 4.4,
    'the piano carried the idle rider backwards',
  );
  until(w, 6);
  const end = w.snapshot();
  assert.equal(end.settled, true);
  assert.equal(end.show?.stomp?.strike?.points, 0);
  assert.equal(end.bossHits, 1);
  assert.equal(end.show?.bank?.boosts?.length ?? 0, 0);
  assert.equal(w.drain().filter((e) => e.sound === 'stomp').length, 1);
});

void test('a late punchline buys another full wait and a real bounce still clears the piano', async (t) => {
  await initPhysics();
  const { wreck: w } = underMachine();
  t.after(() => w.dispose());
  until(w, 3.42);
  w.action('secondary');
  until(w, 5.22);
  const before = w.snapshot();
  assert.equal(before.show?.stomp, undefined);
  assert.equal(before.show?.antics?.farts, 1);
  w.action('primary');
  until(w, 6.5);
  const after = w.snapshot();
  assert.equal(after.bossHits, 2);
  assert.equal(after.show?.stomp, undefined);
  assert.ok(after.focusX > before.focusX + 300);
});

function pushRight(w: CrashWorld) {
  for (let i = 0; i < 600; i++) {
    if (i >= 16 && (i - 16) % 27 === 0) w.action('secondary');
    w.step(STEP);
  }
}

void test('a descending Reaper closes the gap before a dive could clear it', async (t) => {
  await initPhysics();
  const { wreck: w } = underMachine('afterlife');
  t.after(() => w.dispose());
  pushRight(w);
  const escaped = w.snapshot();
  assert.ok(escaped.focusX > w.origin + 800, 'pinned under the scythe');
  assert.equal(escaped.bossHits, 1);
  assert.equal(escaped.show?.bank?.turn, 0);
});

void test('farting steers a jam under the piano but only a rider earns the second hit', async (t) => {
  await initPhysics();
  const { wreck: w } = underMachine();
  t.after(() => w.dispose());
  pushRight(w);
  const clear = w.snapshot();
  const bank = clear.show?.bank;
  assert.ok(clear.focusX > w.origin + 800, 'the active horse is still pinned');
  assert.equal(clear.bossHits, 1);
  assert.equal(clear.show?.stomp, undefined);
  assert.equal(bank?.turn, 0);
  assert.equal(bank?.pot, 0);
  assert.equal(bank?.paid ?? 0, 0);
  assert.equal(bank?.boosts?.length ?? 0, 0);
  w.action('primary');
  until(w, 6);
  const delivered = w.snapshot();
  assert.equal(delivered.bossHits, 2);
  assert.equal(delivered.show?.bounces, 1);
});

void test('every SPLAT lands while pinned, but tapping the same spot cannot renew the run indefinitely', async (t) => {
  await initPhysics();
  emptyRoad(t);
  const { state, wreck } = drop({
    ...launch,
    version: 11,
    world: 'flume',
    catches: 0,
  });
  t.after(() => wreck.dispose());
  for (let i = 0; i < 90; i++) wreck.step(STEP);
  trap(wreck);
  const start = wreck.elapsed;
  let presses = 0;
  for (let i = 0; i < 660; i++) {
    const tap = i % 28 === 0;
    if (tap) wreck.action('special');
    wreck.step(STEP);
    if (tap) assert.equal(state.special?.use, ++presses);
    const show = wreck.snapshot().show;
    if (show?.stomp) {
      assert.ok(presses >= 6);
      assert.ok(wreck.elapsed - start < 3.5);
      assert.equal(show.bounces, 0);
      return;
    }
  }
  assert.fail('a pinned rider got permanent immunity from the boot');
});
