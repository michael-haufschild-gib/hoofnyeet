import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier2d-compat';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { modifiers } from '../lib/game/content';
import { createGame, STEP } from '../lib/game/simulation';
import { drop as stageLanding } from './support/landing';

function fenceCrash() {
  const s = createGame();
  Object.assign(s, {
    landing: 'fence',
    ability: 'ghost',
    vx: 850,
    vy: 250,
  });
  return new CrashWorld(s);
}

function reachClothesline(c: CrashWorld) {
  // The suit is pegged at 4.2 s and closest to the wreck just afterwards.
  for (let i = 0; i < 521; i++) c.step(STEP);
  const suit = [...c.pieces.values()].find(
    (p) => p.part === 'torso' && p.protected,
  );
  assert.equal(suit?.body.isDynamic(), true);
  return suit!.body;
}

void test('Ghost Shift leaves the pegged suit on the fence and launches a free body', async () => {
  await initPhysics();
  const c = fenceCrash();
  try {
    const suit = reachClothesline(c);
    c.action('secondary');
    assert.equal(c.snapshot().abilityReady, false);
    assert.notEqual(c.focus.handle, suit.handle);
    assert.ok(c.focus.linvel().x > 0);
    for (let i = 0; i < 40 && !c.snapshot().settled; i++) {
      for (let tick = 0; tick < 120; tick++) c.step(STEP);
      c.drain();
    }
    assert.equal(c.snapshot().settled, true);
    assert.ok(c.pieces.has(c.focus.handle));
  } finally {
    c.dispose();
  }
});

void test('Confetti keeps the Pianomancer in play after real boss contacts', async () => {
  await initPhysics();
  const s = createGame();
  const equipment = ['confetti'];
  Object.assign(s, {
    contentVersion: 7,
    world: 'carnival',
    boss: true,
    vx: 950,
    vy: 250,
    disaster: 1,
    equipment,
    mod: modifiers(equipment, 'carnival'),
  });
  const c = new CrashWorld(s);
  try {
    const boss = c.snapshot().bodies.find((b) => b.boss)!;
    assert.equal(boss.part, 'piano');
    for (let i = 0; i < 120; i++) c.step(STEP);
    assert.ok(c.snapshot().bossHits > 0);
    assert.equal(c.pieces.get(boss.id)?.boss, true);
    assert.equal(c.pieces.get(boss.id)?.detonateAt, undefined);
    for (let i = 0; i < 1200; i++) c.step(STEP);
    assert.ok(c.snapshot().bossHits >= 5);
    assert.equal(c.pieces.get(boss.id)?.boss, true);
  } finally {
    c.dispose();
  }
});

void test('ground checks tolerate a connected colliderless peg until the suit is released', async () => {
  await initPhysics();
  const c = fenceCrash();
  try {
    // Exercise grounding independently of Ghost Shift's target selection.
    const suit = reachClothesline(c);
    c.possess(suit);
    const hasPeg = () =>
      [...c.connectedBodies().values()].some((body) => !body.numColliders());
    assert.equal(hasPeg(), true);
    while (c.elapsed < 7.5) c.step(STEP);
    assert.equal(hasPeg(), false);
    assert.equal(c.focus.handle, suit.handle);
    assert.equal(c.snapshot().settled, false);

    c.possess(c.head);
    c.head.setTranslation(suit.translation(), true);
    c.action('secondary');
    assert.equal(c.focus.handle, suit.handle);
    c.step(STEP);
    assert.ok(c.focus.linvel().x > 0);
  } finally {
    c.dispose();
  }
});

void test('each 120 Hz snapshot reads one native position per body and preserves an earlier possession', async (t) => {
  await initPhysics();
  const crash = fenceCrash();
  t.after(() => crash.dispose());
  crash.disassemble();
  const focus = crash.spawn('baler', 450, -120, 84, 96);
  crash.possess(focus.body);
  const reads = t.mock.method(RAPIER.RigidBody.prototype, 'translation');
  const first = crash.snapshot();
  const count = reads.mock.callCount();
  const target = first.bodies.find((b) => b.id === first.focusId);
  if (!target) assert.fail('Possessed machine missing from recording');
  const x = first.focusX;
  const y = first.focusY;
  focus.body.setTranslation({ x: 61, y: -3 }, true);
  const second = crash.snapshot();
  assert.notEqual(second.focusX, x);
  assert.deepEqual([target.x, target.y], [x, y]);
  assert.equal(first.carnage?.attachments.length, 5);
  assert.equal(count, first.bodies.length);
});

void test('ordinary debris still collides without streaming force callbacks reserved for fuses', async (t) => {
  await initPhysics();
  const crash = fenceCrash();
  const queue = new RAPIER.EventQueue(true);
  t.after(() => {
    queue.free();
    crash.dispose();
  });
  const parts = new Map<number, string>();
  const drop = (part: string, label = part, boss = false) => {
    const piece = crash.spawn(
      part,
      3000 + parts.size * 300,
      -80,
      64,
      64,
      false,
      boss,
    );
    parts.set(piece.body.collider(0).handle, label);
    piece.body.setLinvel({ x: 0, y: 8 }, true);
    return piece;
  };
  drop('tnt');
  drop('barrel');
  drop('piano');
  drop('piano', 'Pianomancer', true);
  drop('helmet');
  crash.reskin(drop('tnt', 'spent'), 'cube', 64, 64);
  crash.reskin(drop('cube', 'armed'), 'tnt', 64, 64);
  const collisions = new Set<string>();
  const forces = new Set<string>();
  const visit = (hits: Set<string>, a: number, b: number) => {
    const label = parts.get(a) ?? parts.get(b);
    if (label) hits.add(label);
  };
  for (let tick = 0; tick < 72; tick++) {
    crash.world.step(queue);
    queue.drainCollisionEvents((a, b, started) => {
      if (started) visit(collisions, a, b);
    });
    queue.drainContactForceEvents((event) =>
      visit(forces, event.collider1(), event.collider2()),
    );
  }
  assert.deepEqual(collisions, new Set(parts.values()));
  assert.deepEqual(forces, new Set(['tnt', 'barrel', 'piano', 'armed']));
});

void test('crash ticks share one set of limb straps until a body leaves or a tether changes', async (t) => {
  await initPhysics();
  const state = createGame();
  state.landing = 'fence';
  const crash = new CrashWorld(state);
  t.after(() => crash.dispose());
  const links = () => {
    const value = crash.snapshot().carnage?.attachments;
    if (!value) assert.fail('missing limb straps');
    return value;
  };
  const intact = links();
  crash.disassemble();
  const broken = links();
  const before = structuredClone(broken);
  assert.equal(broken.length, 5);
  assert.equal(intact.length, 0);
  assert.equal(links(), broken);

  const lost = broken[2];
  if (!lost) assert.fail('missing third tether');
  const limb = crash.pieces.get(lost.to);
  if (!limb) assert.fail('attachment has no limb');
  crash.retire(limb);
  const remaining = links();
  assert.equal(
    remaining.some((link) => link.to === lost.to),
    false,
  );
  assert.deepEqual(
    remaining.slice(0, 4),
    before.filter((link) => link.to !== lost.to),
  );
  assert.equal(links(), remaining);
  assert.deepEqual(broken, before);

  state.equipment.push('rubber');
  const rubber = links();
  assert.deepEqual(
    rubber,
    remaining.map((link) => ({ ...link, elastic: true })),
  );
  assert.ok(remaining.every((link) => !link.elastic));
  for (const piece of crash.pieces.values())
    if (piece.horse && piece.body !== crash.head && piece.body !== crash.torso)
      crash.retire(piece);
  const head = links();
  assert.deepEqual(
    head.map((link) => link.to),
    [crash.head.handle],
  );
  assert.equal(links(), head);
  assert.deepEqual(broken, before);
});

void test('a sprinting frog rips through the clothesline before the rescue truck arrives', async (t) => {
  await initPhysics();
  const { state, wreck } = stageLanding({
    world: 'gut',
    version: 10,
    ability: 'frog',
    seed: 231891,
    speed: 450,
    quality: 0.6,
  });
  wreck.dispose();
  Object.assign(state, { landing: 'fence', boss: true, disaster: 2 });
  const crash = new CrashWorld(state);
  t.after(() => crash.dispose());
  const step = (tick: number) => {
    if (tick % 36 === 0)
      crash.action(tick % 72 === 0 ? 'primary' : 'secondary');
    crash.step(STEP);
  };
  let tick = 0;
  while (crash.elapsed < 4.21) step(tick++);
  const caught = crash.snapshot();
  assert.equal(caught.aftermath?.id, 'fence');
  assert.equal(caught.aftermath?.active, true);
  const posts = [...crash.pieces.values()].filter(
    (p) => p.part === 'bone' && p.body.isFixed(),
  );
  assert.equal(posts.length, 2);
  const x = crash.focus.translation().x;
  while (crash.elapsed < 4.92) step(tick++);
  const lead = crash.focus.translation().x;
  assert.ok(
    lead > x + 4,
    `pinned to laundry at ${lead.toFixed(2)}m after entering at ${x.toFixed(2)}m`,
  );
  assert.equal(crash.snapshot().aftermath, undefined);
  assert.equal(caught.aftermath?.active, true);
  for (const pole of posts)
    assert.equal(pole.body.isValid() && pole.body.isFixed(), false);
  while (crash.elapsed < 24 && !crash.snapshot().settled) step(tick++);
  const end = crash.snapshot();
  assert.equal(end.settled, true);
  assert.equal(end.bossHits, 3);
  assert.equal(end.show?.bounces, 10);
});
