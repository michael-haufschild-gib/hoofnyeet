import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { brakeAt } from '../lib/game/catalogue/encores/banking';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import type { WorldId } from '../lib/game/content';

type Style = 'left' | 'right' | 'both' | 'idle';
const endings = ['haymakers', 'overpressure', 'gutSwing'];

function perform(style: Style, world: WorldId, version = 10) {
  const { wreck: w } = drop({
    world,
    speed: 810,
    version,
    catches: 3,
    flips: 2,
    quality: 0.95,
    seed: 9265,
  });
  const cues = new Set<string>();
  const props = new Set<string>();
  const impact: string[] = [];
  const anchors = new Set<number>();
  const heights: number[] = [];
  let peak = 0;
  let closest = Infinity;
  try {
    for (let n = 0; n < 25 * 120; n++) {
      if (n % 24 === 3 && style !== 'idle')
        w.action(
          style === 'left' || (style === 'both' && n % 48 === 3)
            ? 'primary'
            : 'secondary',
        );
      w.step(STEP);
      for (const e of w.drain())
        if (e.sound && w.elapsed > 13) impact.push(e.sound);
      if (n % 4 !== 2) continue;
      const f = w.snapshot();
      peak = Math.max(peak, f.bodies.length);
      for (const cue of f.sketches ?? []) {
        if (!endings.includes(cue.effect)) continue;
        cues.add(cue.effect);
        if (cue.effect === 'haymakers') {
          const [, left, right] = cue.sockets.map((id) =>
            f.bodies.find((b) => b.id === id),
          );
          if (left && right)
            closest = Math.min(
              closest,
              Math.hypot(left.x - right.x, left.y - right.y),
            );
        }
        for (const id of cue.sockets) anchors.add(id);
      }
      for (const b of f.bodies) {
        if (!anchors.has(b.id)) continue;
        props.add(b.part);
        if (b.id === anchors.values().next().value) heights.push(b.y);
      }
      if (f.settled) break;
    }
    const last = w.snapshot();
    const bank = last.show?.bank;
    const boot = last.show?.stomp;
    if (!boot?.strike || !last.settled || !bank)
      assert.fail('Missing real boot');
    assert.equal(boot.strike.points, bank.paid ?? 0);
    assert.ok(peak <= 80);
    return {
      props,
      cues: [...cues],
      impact,
      tail: boot.at - brakeAt(bank),
      heights,
      closest,
    };
  } finally {
    w.dispose();
  }
}

void test('the final load listens to both hands without a timing requirement and keeps all the points', async () => {
  await initPhysics();
  const fist = perform('left', 'farm');
  const gas = perform('right', 'farm');
  const mix = perform('both', 'farm');
  assert.deepEqual(
    [fist, gas, mix].map((x) => x.cues),
    endings.map((x) => [x]),
  );
  assert.ok(fist.props.has('haymaker') && fist.impact.includes('metalcrash'));
  assert.ok(
    fist.closest < 455,
    'both mitts should reach the pile, closest ' + fist.closest,
  );
  assert.ok(gas.impact.includes('monster-belch'));
  assert.ok(mix.props.has('sheep') && mix.props.has('hay'));
  for (const result of [fist, gas, mix]) {
    assert.ok(result.props.has('baler'));
    assert.ok(Math.max(...result.heights) - Math.min(...result.heights) > 150);
    assert.ok(result.tail < 4.1, 'no waiting in a silent pile');
  }
});

void test('the same mix knocks down the local scenery, classic piano and archived hands still work', async () => {
  await initPhysics();
  const sea = perform('both', 'reef');
  assert.ok(
    sea.props.has('drain') &&
      sea.props.has('stopper') &&
      sea.props.has('pearl'),
  );
  assert.equal(sea.props.has('baler'), false);
  const original = perform('both', 'farm', 9);
  assert.deepEqual(original.cues, []);
  assert.ok(original.impact.includes('piano'));
  const idle = perform('idle', 'farm');
  assert.deepEqual(idle.cues, []);
});

void test('a late punch sideswipes the loose pile while a fart launches it, with no motor, fuel or faraway victims', async (t) => {
  await initPhysics();
  function ride(action?: 'primary' | 'secondary') {
    const { wreck: w } = drop({
      version: 10,
      catches: 3,
      speed: 810,
      quality: 0.95,
      seed: 9265,
    });
    t.after(() => w.dispose());
    for (let i = 0; i < 13.95 * 120; i++) {
      if (i % 24 === 3 && i < 12.6 * 120) w.action('primary');
      w.step(STEP);
    }
    const rig = w.snapshot();
    assert.ok(w.elapsed > brakeAt(rig.show?.bank));
    assert.equal(rig.show?.stomp, undefined);
    const jaw = w.head.translation();
    function tile(offset: number) {
      const p = w.spawn('crate', jaw.x * 40 + offset, jaw.y * 40 - 27, 40, 40);
      p.body.collider(0).setCollisionGroups(0x00040008);
      p.body.setGravityScale(0, true);
      return p;
    }
    const close = tile(50),
      far = tile(490),
      secured = tile(-55);
    secured.protected = true;
    if (action) w.action(action);
    for (let i = 0; i < 20; i++) w.step(STEP);
    const f = w.snapshot();
    assert.equal(f.show?.bank, rig.show?.bank);
    assert.ok(w.boostUntil < w.elapsed);
    return {
      near: close.body.linvel(),
      far: far.body.linvel(),
      held: secured.body.linvel(),
      focus: w.focus.translation(),
    };
  }
  const base = ride(),
    fist = ride('primary'),
    gas = ride('secondary');
  assert.ok(fist.near.x > base.near.x + 8);
  assert.ok(gas.near.y < base.near.y - 8);
  assert.ok(fist.near.x > gas.near.x + 4);
  assert.ok(gas.near.y < fist.near.y - 4);
  for (const beat of [fist, gas]) {
    assert.deepEqual(beat.far, base.far);
    assert.deepEqual(beat.held, base.held);
  }
});

void test('a signature finale has its own stage until the boot, with no second load of random junk', async () => {
  await initPhysics();
  for (const hand of ['primary', 'secondary', 'mixed']) {
    const { wreck: w } = drop({
      version: 10,
      speed: 810,
      catches: 3,
      flips: 2,
      quality: 0.95,
      seed: 9265,
    });
    const stamp = new Set<number>(),
      cast = new Set<number>();
    let played = 0,
      hit = 0;
    try {
      for (let i = 0; i < 22 * 120; i++) {
        if (i % 24 === 3)
          w.action(
            hand === 'mixed'
              ? i % 48 === 3
                ? 'primary'
                : 'secondary'
              : hand === 'primary'
                ? 'primary'
                : 'secondary',
          );
        w.step(STEP);
        if (i % 4 !== 2) continue;
        const frame = w.snapshot();
        const entering = frame.sketches?.find((c) =>
          endings.includes(c.effect),
        );
        if (entering && !played) played = entering.at;
        if (frame.show?.stomp?.strike) hit = frame.show.stomp.strike.at;
        for (const b of frame.bodies) {
          if (!played) stamp.add(b.id);
          else if (!stamp.has(b.id) && Math.max(b.w, b.h) > 55) cast.add(b.id);
        }
        if (frame.settled) break;
      }
      assert.ok(
        hit - played > 1.28 && hit - played < 2.46,
        'shoe should follow the visible recoil, elapsed ' + (hit - played),
      );
      assert.ok(
        cast.size <= 7,
        hand + ' dragged on ' + cast.size + ' large actors at curtain call',
      );
    } finally {
      w.dispose();
    }
  }
});
