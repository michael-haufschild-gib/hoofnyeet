import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import { createGame, STEP, type GameState } from '../lib/game/simulation';
import { boardingOrder, GATE, passGate } from '../lib/game/catalogue/crew';
import * as beats from '../lib/game/catalogue/crash-show';
import { CRASH_SETTLE_SECONDS } from '../lib/game/catalogue/escalation';

function until(c: CrashWorld, time: number) {
  while (c.elapsed + 1e-8 < time) c.step(STEP);
  c.drain();
}

async function play(
  check: (c: CrashWorld) => void,
  options: Partial<GameState> = {},
) {
  await initPhysics();
  const c = new CrashWorld(
    Object.assign(
      createGame(),
      {
        contentVersion: 7,
        launched: true,
        phase: 'landing',
        crew: boardingOrder('farm', 123),
        impactX: 3000,
        vx: 580,
        vy: 400,
      },
      options,
    ),
  );
  try {
    for (const at of [8, 8.5, 9]) {
      until(c, at);
      c.action('primary');
    }
    assert.equal(c.snapshot().kicks, 0);
    check(c);
  } finally {
    c.dispose();
  }
}

function spend(c: CrashWorld) {
  c.action('secondary');
  until(c, 13.3);
}

function expectBlockedStomp(c: CrashWorld) {
  c.action('primary');
  const blocked = c.snapshot();
  assert.equal(blocked.show?.stomp, undefined);
  assert.equal(beats.stompReady(blocked), false);
}

void test('last rebound and volunteer must resolve before a primary press can stomp', async () => {
  await play((c) => {
    c.action('secondary');
    until(c, 12.9);
    c.action('primary');
    const last = c.snapshot();
    assert.equal(last.show?.lastTap?.grade, 'perfect');
    assert.equal(last.show?.waiting.length, 1);
    until(c, 13.3);
    expectBlockedStomp(c);
    c.action('secondary');
    const ready = c.snapshot();
    assert.equal(ready.show?.calls, 1);
    assert.equal(beats.stompReady(ready), true);
    assert.equal(beats.stompReady({ ...ready, kicks: 1 }), false);
    assert.equal(beats.stompReady({ ...ready, show: undefined }), false);
    assert.equal(beats.stompReady({ ...ready, settled: true }), false);
    c.action('primary');
    assert.equal(c.snapshot().show?.stomp?.at, c.elapsed);
    assert.equal(beats.stompReady(c.snapshot()), false);
  });
});

void test('boarding passes survive late presses and the final grace tick can still rebound', async () => {
  const crew = passGate(boardingOrder('farm', 87), GATE.first, true, 0.5);
  await play(
    (c) => {
      c.action('secondary');
      until(c, 13.25);
      c.action('primary');
      assert.equal(c.snapshot().show?.lastTap?.grade, 'good');
      assert.equal(c.snapshot().show?.stomp, undefined);
      c.action('secondary');
      until(c, 13.3 - STEP);
      expectBlockedStomp(c);
      c.step(STEP);
      assert.equal(beats.stompReady(c.snapshot()), true);
    },
    { crew },
  );
});

void test('unspent moves and their delayed releases take priority over the last stomp', async () => {
  const delayed: GameState['ability'][] = ['spring', 'blackhole'];
  for (const ability of delayed)
    await play(
      (c) => {
        until(c, 13.3);
        expectBlockedStomp(c);
        c.action('secondary');
        expectBlockedStomp(c);
        assert.equal(c.snapshot().abilityPending, true);
        until(c, ability === 'spring' ? 13.55 : 14.32);
        assert.equal(beats.stompReady(c.snapshot()), true);
        c.action('primary');
        assert.equal(c.snapshot().show?.stomp?.at, c.elapsed);
      },
      { ability },
    );
});

void test('old recordings, failed launches and unlaunched crews never gain a stomp', async () => {
  for (const opts of [
    { crew: undefined },
    { failed: true },
    { launched: false },
  ])
    await play((c) => {
      spend(c);
      c.action('primary');
      until(c, 14.5);
      assert.equal(c.snapshot().show?.stomp, undefined);
    }, opts);
});

function isolate(c: CrashWorld, height: number, vy = 0) {
  spend(c);
  const focus = c.spawn('helmet', 20000, -height, 60, 45, true).body;
  c.possess(focus);
  focus.setLinvel({ x: 0, y: vy }, true);
}

function strike(c: CrashWorld) {
  const start = c.snapshot();
  const quote = beats.stompCharge(start);
  c.action('primary');
  const first = c.snapshot().show?.stomp;
  if (!first) assert.fail('primary should begin exactly one windup');
  assert.deepEqual(first.charge, quote);
  assert.deepEqual(
    [first.at, first.x, first.y, first.bodyId],
    [start.time, start.focusX, start.focusY, start.focusId],
  );
  for (let n = 0; n < 35; n++) {
    c.action('primary');
    c.step(STEP);
  }
  assert.equal(c.snapshot().show?.stomp?.strike, undefined);
  assert.ok(c.focus.linvel().y < 1);
  c.step(STEP);
  assert.ok(c.focus.linvel().y > 15);
  assert.equal(c.snapshot().show?.stomp?.strike, undefined);
  for (let n = 0; n < 360 && !c.snapshot().show?.stomp?.strike; n++) {
    c.action('primary');
    c.step(STEP);
  }
  const hit = c.snapshot();
  const receipt = hit.show?.stomp?.strike;
  if (!receipt) assert.fail('the descending rig must make a real strike');
  assert.equal(first.strike, undefined);
  assert.equal(receipt.at, c.elapsed);
  assert.ok(receipt.at > first.at + beats.STOMP_WINDUP);
  assert.ok(receipt.energy >= 0 && receipt.energy <= 1);
  assert.equal(receipt.points, quote.points);
  assert.equal(receipt.energy, quote.energy);
  assert.equal(hit.havoc - start.havoc, receipt.points);
  assert.equal(hit.settled, false);
  const events = c
    .drain()
    .filter((e) => e.sound === 'stomp' || e.sound === 'wallop');
  assert.deepEqual(
    events.map((e) => [e.sound, e.x, e.y, e.time]),
    [
      ['stomp', first.x, first.y, first.at],
      ['wallop', receipt.x, receipt.y, receipt.at],
    ],
  );
  return receipt;
}

void test('the receipt uses the real solver contact and cannot award the strike twice', async () => {
  await play((c) => {
    isolate(c, 4400);
    const piece = c.spawn('bone', 20130, -20, 44, 36);
    const startSize = c.pieces.size;
    const hit = strike(c);
    assert.ok(Math.abs(hit.y) < 6);
    const seen: number[][] = [];
    const collider = c.focus.collider(0);
    c.world.contactPairsWith(collider, (other) => {
      c.world.contactPair(collider, other, (m) => {
        const p = m.solverContactPoint(0);
        if (p) seen.push([c.origin + p.x * SCALE, p.y * SCALE]);
      });
    });
    assert.deepEqual(seen, [[hit.x, hit.y]]);
    assert.ok(piece.body.linvel().y < -2);
    assert.ok(c.pieces.size > startSize);
    const score = c.snapshot().havoc;
    for (let n = 0; n < 80; n++) {
      c.action('primary');
      c.step(STEP);
    }
    assert.equal(c.snapshot().settled, false);
    assert.equal(
      c.drain().some((e) => e.sound === 'stomp' || e.sound === 'wallop'),
      false,
    );
    assert.equal(c.snapshot().havoc, score);
    until(c, hit.at + 3);
    assert.equal(c.snapshot().settled, true);
    assert.deepEqual(c.snapshot().show?.stomp?.strike, hit);
  });
});

void test('apex timing and altitude reward an airborne finisher over a ground press', async () => {
  async function award(height: number, vy: number) {
    let points = 0;
    await play((c) => {
      isolate(c, height, vy);
      points = strike(c).points;
    });
    return points;
  }
  const apex = await award(720, 0);
  assert.ok(apex > (await award(720, 10)));
  assert.ok(apex > (await award(35, 0)));
  assert.ok(apex <= 5000);
});

void test('a struck rig still needs uninterrupted physical support to settle', async () => {
  await play((c) => {
    isolate(c, 75);
    const hit = strike(c);
    c.focus.setTranslation({ x: 500, y: -2 }, true);
    c.focus.setLinvel({ x: 0, y: 0 }, true);
    c.focus.setAngvel(0, true);
    c.focus.setGravityScale(0, true);
    until(c, hit.at + CRASH_SETTLE_SECONDS + 1);
    assert.equal(c.snapshot().settled, false);
    c.focus.setGravityScale(1, true);
    c.focus.setLinvel({ x: 0, y: 1 }, true);
    until(c, hit.at + 9);
    assert.equal(c.snapshot().settled, true);
  });
});

void test('a full stage keeps its actors and never trades them for extra fragments', async () => {
  await play((c) => {
    isolate(c, 420);
    while (c.pieces.size < 80)
      c.spawn('helmet', -80 * c.pieces.size, -30, 36, 32);
    const before = [...c.pieces.keys()];
    strike(c);
    assert.deepEqual([...c.pieces.keys()], before);
    assert.equal(c.snapshot().bodies.length, 80);
  });
});

void test('airborne cargo cannot trigger the stomp before a supported impact', async () => {
  await play((c) => {
    isolate(c, 3800);
    const flying = c.spawn('cube', 20000, -3480, 95, 95);
    flying.scored = true;
    const hit = strike(c);
    assert.ok(Math.abs(hit.y) < 150);
    assert.equal(hit.points, 900);
    until(c, 19);
    assert.equal(c.snapshot().settled, true);
  });
});

void test('the pad quotes the complete apex window and caps even an extreme flight', () => {
  const frame = { focusY: -140, velocityX: 1200, velocityY: -50 };
  const rising = beats.stompCharge(frame);
  assert.equal(rising.apex, true);
  assert.equal(rising.timing, 1);
  assert.equal(rising.points, 2150);
  assert.deepEqual(beats.stompCharge({ ...frame, velocityY: 50 }), rising);
  assert.equal(beats.stompCharge({ ...frame, velocityY: -51 }).apex, false);
  assert.equal(beats.stompCharge({ ...frame, focusY: -139 }).apex, false);
  assert.equal(beats.stompCharge({ ...frame, focusY: -30 }).points, 50);
  assert.equal(beats.stompCharge({ ...frame, focusY: -5000 }).points, 5000);
});

void test('one empty slot allows one floor-only splash with no bonus boss hits', async () => {
  await play(
    (c) => {
      isolate(c, 600);
      while (c.pieces.size < 79)
        c.spawn('helmet', -80 * c.pieces.size, -30, 36, 32);
      const before = c.snapshot();
      const seen = new Set(c.pieces.keys());
      strike(c);
      assert.equal(c.pieces.size, 80);
      const extras = [...c.pieces.values()].filter(
        (p) => !seen.has(p.body.handle),
      );
      assert.equal(extras.length, 1);
      const hat = extras[0];
      if (!hat) assert.fail('expected one hard hat to use the spare slot');
      assert.equal(hat.part, 'helmet');
      assert.equal(hat.scored, true);
      const mask = hat.body.collider(0).collisionGroups();
      for (const piece of c.pieces.values()) {
        const group = piece.body.collider(0).collisionGroups();
        assert.equal(mask & (group >>> 16), 0);
      }
      until(c, 18);
      assert.equal(c.snapshot().bossHits, before.bossHits);
      assert.equal(c.snapshot().settled, true);
      assert.ok(hat.body.translation().y < 0);
    },
    { boss: true },
  );
});

void test('a borrowed explosive can return control mid-dive without losing the quote', async () => {
  await play((c) => {
    spend(c);
    const shell = c.spawn('tnt', 20000, -800, 64, 64);
    c.possess(shell.body);
    shell.activated = true;
    shell.detonateAt = c.elapsed + 0.14;
    const before = c.snapshot();
    c.action('primary');
    const windup = structuredClone(c.snapshot().show?.stomp);
    for (let tick = 0; tick < 1200 && !c.snapshot().settled; tick++)
      c.step(STEP);
    const end = c.snapshot();
    assert.equal(end.settled, true);
    assert.equal(end.focusId, c.head.handle);
    assert.equal(end.show?.stomp?.bodyId, before.focusId);
    assert.equal(windup?.strike, undefined);
    assert.equal(
      end.show?.stomp?.strike?.points,
      beats.stompCharge(before).points,
    );
    assert.equal(c.drain().filter((e) => e.sound === 'wallop').length, 1);
  });
});

void test('a piano encore after windup cannot advertise an unusable kick', async () => {
  const equipment: string[] = [];
  await play(
    (c) => {
      isolate(c, 300);
      equipment.push('piano', 'ghostly');
      c.action('primary');
      c.spawn('piano', 20000, -320, 120, 100);
      c.step(STEP);
      assert.equal(c.snapshot().combinations?.at(-1)?.kind, 'haunted-encore');
      assert.equal(c.snapshot().kicks, 0);
    },
    { equipment },
  );
});
