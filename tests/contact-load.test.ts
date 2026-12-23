import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

function touchdown(vx: number, vy: number, version = 10) {
  const { state, wreck } = drop({ version, catches: 0 });
  wreck.dispose();
  state.vx = vx;
  state.vy = vy;
  state.impactSpeed = Math.hypot(vx, vy);
  const arena = new CrashWorld(state);
  try {
    for (let i = 0; i < 10; i++) {
      arena.step(STEP);
      const sample = arena.snapshot();
      const cue = sample.carnage?.cues.find((c) => c.kind === 'impact');
      if (!cue) continue;
      const sound = arena.drain().find((e) => e.carnage?.id === cue.id);
      const body = sample.bodies.find((b) => b.id === cue.bodyId);
      return { cue, sound, body };
    }
    assert.fail('Missing touchdown');
  } finally {
    arena.dispose();
  }
}

void test('the same launch speed can scrape the hide, hammer a hoof or blow a hole in it', async () => {
  await initPhysics();
  const r = 1150;
  const hits = [118, 584, 1100].map((vy) =>
    touchdown(Math.sqrt(r * r - vy * vy), vy),
  );
  assert.deepEqual(
    hits.map((h) => h.cue.contact?.grade),
    [1, 2, 3],
  );
  assert.deepEqual(
    hits.map((h) => h.body?.injury),
    [1, 2, 3],
  );
  assert.deepEqual(
    hits.map((h) => h.sound?.sound),
    ['hide-scrape', 'meat-slap', 'gut-bomb'],
  );
  const [graze, slam, burst] = hits;
  if (!graze || !slam || !burst) assert.fail('Three grades required');
  assert.ok(
    graze.cue.power < slam.cue.power && slam.cue.power < burst.cue.power,
  );
  assert.ok((graze.cue.contact?.slide ?? 0) > 15);
  assert.ok(
    (burst.cue.contact?.speed ?? 0) > 24,
    'preserve the actual fall before the physics cap',
  );
  for (const h of hits) {
    assert.ok(h.cue.contact?.rig);
    assert.deepEqual(h.sound?.carnage?.contact, h.cue.contact);
    assert.equal(h.cue.y, 0);
    assert.equal(h.cue.contact.ny, 1);
    assert.equal(h.cue.contact.nx, 0);
    assert.ok(h.body && Math.abs(h.cue.x - h.body.x) < h.body.w);
  }
});

void test('old wrecks retain their original absolute speed and sound', async () => {
  await initPhysics();
  const old = touchdown(1070, 130, 9);
  assert.equal(old.cue.contact, undefined);
  assert.equal(old.cue.power, 2.2);
  assert.equal(old.sound?.sound, 'blood-bag');
});

void test('each body reuses its own pre-impact velocity without moving recorded poses', async () => {
  await initPhysics();
  const { wreck } = drop({ version: 11, catches: 0 });
  try {
    const left = wreck.spawn('piano', -800, -900, 140, 110);
    const right = wreck.spawn('piano', 800, -900, 140, 110);
    left.body.setLinvel({ x: 3, y: -4 }, true);
    right.body.setLinvel({ x: -8, y: 6 }, true);
    wreck.step(STEP);
    const a = left.arrival;
    const b = right.arrival;
    if (!a || !b) assert.fail('Both pianos need pre-impact samples');
    assert.notEqual(a, b);
    assert.deepEqual([a.x, a.y, b.x, b.y], [3, -4, -8, 6]);
    assert.equal(left.impactSpeed, 5);
    assert.equal(right.impactSpeed, 10);
    const first = wreck.snapshot();
    const kept = first.bodies.map((pose) => ({ ...pose }));
    left.body.setLinvel({ x: -5, y: 12 }, true);
    right.body.setLinvel({ x: 7, y: -24 }, true);
    wreck.step(STEP);
    assert.equal(left.arrival, a);
    assert.equal(right.arrival, b);
    assert.deepEqual([a.x, a.y, b.x, b.y], [-5, 12, 7, -24]);
    assert.notDeepEqual(wreck.snapshot().bodies, kept);
    assert.deepEqual(first.bodies, kept);
  } finally {
    wreck.dispose();
  }
});

void test('real scenery collisions leave a directional, bounded and immutable record', async () => {
  await initPhysics();
  const { wreck } = drop({ version: 10, catches: 3, speed: 824 });
  let mark = '';
  let original;
  const times: number[] = [];
  try {
    for (let i = 0; i < 1800; i++) {
      if (i % 54 === 38) wreck.action('primary');
      if (i % 49 === 40) wreck.action('secondary');
      wreck.step(STEP);
      for (const e of wreck.drain()) {
        if (e.sound === 'gut-bomb') times.push(wreck.elapsed);
      }
      if (i === 90) {
        original = wreck.snapshot().carnage?.cues;
        mark = JSON.stringify(original);
      }
    }
    const cues = wreck.snapshot().carnage?.cues ?? [];
    assert.equal(JSON.stringify(original), mark);
    const hits = cues.filter((c) => c.contact);
    assert.ok(hits.length > 8 && hits.length < 73, 'keep the loudest beats');
    assert.ok(
      hits.some(
        (c) => c.propId !== undefined && Math.abs(c.contact?.nx ?? 0) > 0.4,
      ),
    );
    assert.equal(new Set(hits.map((c) => c.contact?.grade)).size, 3);
    assert.ok(times.length > 0);
    for (let i = 1; i < times.length; i++)
      assert.ok(
        (times[i] ?? 0) - (times[i - 1] ?? 0) >= 2.3,
        'no wall of explosions',
      );
  } finally {
    wreck.dispose();
  }
});

void test('the actual boot strike owns one wet impact at its support even with no fuel or touches left', async () => {
  await initPhysics();
  const { wreck } = drop({ version: 10, catches: 0 });
  try {
    for (let i = 0; i < 3100 && !wreck.snapshot().settled; i++) {
      wreck.step(STEP);
      wreck.drain();
    }
    const w = wreck.snapshot();
    const strike = w.show?.stomp?.strike;
    const squash = w.carnage?.cues.filter((c) => c.contact?.boot);
    if (!strike || !squash?.[0])
      assert.fail('Missing support or boot pressure');
    const stamp = squash[0];
    assert.equal(squash.length, 1);
    assert.equal(stamp.at, strike.at);
    assert.equal(stamp.x, strike.x);
    assert.equal(stamp.y, strike.y);
    assert.equal(stamp.bodyId, w.show?.stomp?.bodyId);
    assert.equal(stamp.contact?.grade, 3);
    assert.equal(stamp.contact?.glass, undefined);
    assert.equal(w.settled, true);
  } finally {
    wreck.dispose();
  }
});

void test('a bloody mark travels on a real struck prop at the local point of contact', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 10, catches: 3, speed: 824 });
  t.after(() => wreck.dispose());
  let found = 0;
  for (let i = 0; i < 1630; i++) {
    if (i % 54 === 38) wreck.action('primary');
    wreck.step(STEP);
    const hits = wreck
      .drain()
      .flatMap((e) =>
        e.carnage?.contact &&
        e.carnage.contact.grade > 1 &&
        e.carnage.propId !== undefined
          ? [e.carnage]
          : [],
      );
    if (!hits.length) continue;
    const f = wreck.snapshot();
    for (const c of hits) {
      const b = f.bodies.find((b) => b.id === c.propId);
      const mark = c.contact?.stain;
      if (!b || !mark) continue;
      const pose = f.carnage?.cues.find((hit) => hit.id === c.id);
      assert.deepEqual(pose?.contact?.stain, mark);
      assert.ok(mark.size >= 0.4 && mark.size <= 0.8);
      const x = mark.u * b.w,
        y = mark.v * b.h;
      const dx = b.x + Math.cos(b.angle) * x - Math.sin(b.angle) * y - c.x;
      const dy = b.y + Math.sin(b.angle) * x + Math.cos(b.angle) * y - c.y;
      assert.ok(Math.hypot(dx, dy) < Math.hypot(b.w, b.h) * 0.36, b.part);
      found++;
    }
  }
  assert.ok(found >= 2, 'at least two hits got their own print, got ' + found);
});
