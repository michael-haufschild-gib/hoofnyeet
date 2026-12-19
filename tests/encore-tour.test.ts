import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { ringAt } from '../lib/game/catalogue/encores/banking';
import { stageSpace } from '../lib/game/art/optics';
import { operatingPose } from '../lib/game/effects/surgery/blocking';
import { tablePose } from '../lib/game/effects/pinball/blocking';
import { operaPose, platePose } from '../lib/game/effects/opera/blocking';
import { until } from './support/encore';
import { drop } from './support/landing';

const screen = {
  w: 390,
  h: 735,
  top: 166,
  bottom: 640,
  x: 264,
  y: 465,
  zoom: 0.31,
};

function play(w: CrashWorld, start: number, end: number, offset = 0) {
  for (let i = start; i < end; i++) {
    until(w, ringAt(i) + offset);
    w.action('primary');
    w.action('primary');
    until(w, ringAt(i) + offset + 0.2);
    w.action('secondary');
  }
  return w.snapshot();
}

void test('a full bounce sequence rolls the complete carriage into shot before settlement', async (t) => {
  await initPhysics();
  const { wreck } = drop();
  t.after(() => wreck.dispose());
  const mid = play(wreck, 0, 7);
  const first = mid.carnage?.cues.find(
    (c) => c.kind === 'landing' && c.stage === 0,
  );
  assert.ok(first && first.at >= 8 && first.at < 8.02);
  assert.ok(mid.bodies.some((p) => p.part === 'ufo'));
  const end = play(wreck, 7, 10);
  assert.deepEqual(
    end.carnage?.cues.filter((c) => c.kind === 'landing').map((c) => c.stage),
    [0, 1, 2, 3, 4],
  );
  assert.equal(mid.carnage?.cues.filter((c) => c.kind === 'landing').length, 2);
});

void test('the eighth and ninth bounces sing back and only the tenth releases the teeth', async (t) => {
  await initPhysics();
  const { wreck } = drop({ finale: 'opera' });
  t.after(() => wreck.dispose());
  play(wreck, 0, 7);
  until(wreck, ringAt(7) - 0.31);
  const before = wreck.snapshot();
  const duet = before.show?.duet;
  assert.ok(duet && !duet.first);
  const singing = operaPose(screen, duet, before.time, false, true);
  assert.ok(singing && singing.voice > 0.4);
  assert.equal(singing.cue, undefined, 'no conflicting HONK prompt');
  const mid = play(wreck, 7, 9, -0.21);
  const live = mid.show?.duet;
  assert.ok(live?.first?.hit && live.second?.hit && !live.bite);
  assert.ok(stageSpace(mid) > 0.96);
  const pose = operaPose(screen, live, mid.time, false, true);
  assert.ok(pose && platePose(screen, pose, 0) && platePose(screen, pose, 1));
  const end = play(wreck, 9, 10, 0.24);
  const bite = end.show?.duet?.bite;
  assert.ok(
    bite && end.bodies.some((b) => b.id === bite.bodyId && b.part === 'teeth'),
  );
  assert.equal(live.bite, undefined);
  assert.equal(duet.first, undefined);
  assert.equal(
    wreck.drain().filter((e) => e.sound === 'foley-reply').length,
    2,
  );
});

void test('three physical links, a surgeon on the tenth, then the follow-up severs the thread', async (t) => {
  await initPhysics();
  const { wreck } = drop({ finale: 'surgery' });
  t.after(() => wreck.dispose());
  const seventh = play(wreck, 0, 7);
  assert.equal(seventh.show?.surgery?.links.length, 1);
  assert.ok(operatingPose(screen, seventh, false));
  const ninth = play(wreck, 7, 9);
  assert.equal(ninth.show?.surgery?.links.length, 3);
  const end = play(wreck, 9, 10, 0.26);
  const yank = end.show?.surgery?.yank;
  assert.ok(
    yank &&
      end.bodies.some((b) => b.part === 'surgeon' && b.id === yank.bodyId),
  );
  until(wreck, 13.55);
  const after = wreck.snapshot();
  assert.ok(after.show?.surgery?.cutAt);
  assert.equal(ninth.show?.surgery?.yank, undefined);
  assert.equal(seventh.show?.surgery?.links.length, 1);
});

async function pinballRun(offset: number, t: import('node:test').TestContext) {
  await initPhysics();
  const { wreck } = drop({ finale: 'billiards' });
  t.after(() => wreck.dispose());
  const eighth = play(wreck, 0, 8, offset);
  const game = tablePose(screen, eighth.show?.pinball, eighth.time, false);
  assert.ok(game?.shot && game.shot.turn === 0);
  assert.equal(game.aiming, undefined);
  const last = play(wreck, 8, 10, offset);
  const table = last.show?.pinball;
  assert.equal(table?.shots.length, 3);
  assert.deepEqual(
    table?.shots.map((s) => s.banks),
    [2, 2, 2],
  );
  assert.ok(table?.shots[1]?.potted);
  assert.equal(table?.shots[2]?.potted, undefined);
  until(wreck, last.time + 0.54);
  const payout = wreck.snapshot();
  assert.ok(payout.show?.pinball?.puntAt);
  assert.equal(payout.show?.pinball?.shots[2]?.chain, 3);
  assert.equal(eighth.show?.pinball?.shots.length, 1);
  assert.ok(!payout.settled);
  return payout.show?.pinball?.shots.map((b) => b.banks);
}

void test('three golden pinball pots double every cushion contact', async (t) => {
  assert.deepEqual(await pinballRun(0, t), [2, 2, 2]);
});
void test('late bounces still double all three pinball banks', async (t) => {
  assert.deepEqual(await pinballRun(0.265, t), [2, 2, 2]);
});
void test('early bounces still double all three pinball banks', async (t) => {
  assert.deepEqual(await pinballRun(-0.275, t), [2, 2, 2]);
});

void test('skipping the last bounce keeps the dentures but uses the fuel', async (t) => {
  await initPhysics();
  const { wreck } = drop({ finale: 'opera' });
  t.after(() => wreck.dispose());
  play(wreck, 0, 8);
  until(wreck, ringAt(8));
  wreck.action('primary');
  until(wreck, ringAt(9) - 0.36);
  assert.equal(wreck.snapshot().show?.bank?.pot, 1000);
  until(wreck, 16.12);
  const end = wreck.snapshot();
  assert.equal(end.show?.bank?.state, 'banked');
  assert.ok(end.show?.duet?.second?.hit);
  assert.equal(end.show?.duet?.bite, undefined);
  assert.equal(end.settled, true);
  assert.equal(end.show?.bank?.lost, undefined);
  assert.equal(end.show?.bank?.boosts?.at(-1)?.points, 1000);
  assert.ok(end.show?.stomp?.strike);
});

void test('the exposed aftermath frame and its paired stage appear and retire together in v8', async (t) => {
  await initPhysics();
  const { wreck } = drop();
  t.after(() => wreck.dispose());
  play(wreck, 0, 1);
  assert.equal(wreck.snapshot().aftermath, undefined);
  until(wreck, 4.03);
  assert.equal(wreck.snapshot().aftermath?.active, false);
  until(wreck, 4.35);
  assert.equal(wreck.snapshot().aftermath?.active, true);
  const active = wreck.snapshot();
  assert.equal(
    active.bodies.some((body) => body.id === active.aftermath?.propId),
    true,
  );
  play(wreck, 3, 6);
  assert.equal(wreck.snapshot().aftermath?.active, false);
});

// Real 30 Hz Grand Tour input in Vault, including bounces just ahead of
// all three old flipper windows. Time is measured in 120 Hz solver ticks.
const vault = [25, 273, 462, 593, 900, 1001, 1066, 1196, 1333, 1510];

function rack(
  t: import('node:test').TestContext,
  ticks: number[],
  version = 10,
) {
  const { wreck } = drop({
    world: 'vault',
    version,
    seed: 396121,
    passives: ['rubber', 'beans', 'wings', 'magnet'],
    finale: 'billiards',
  });
  t.after(() => wreck.dispose());
  for (const tick of ticks) {
    until(wreck, tick / 120);
    wreck.action('primary');
  }
  assert.equal(wreck.snapshot().show?.bounces, ticks.length);
  return wreck;
}

void test('the machine honours real bounces even when the old flipper missed all three', async (t) => {
  await initPhysics();
  const wreck = rack(t, vault);
  const current = wreck.snapshot().show?.pinball;
  assert.equal(current?.shots.length, 3);
  assert.equal(current?.shots[2]?.potted, undefined);
  until(wreck, 14.3);
  const final = wreck.snapshot().show?.pinball;
  assert.ok(final?.puntAt);
  assert.deepEqual(
    final.shots.map((s) => s.points),
    [150, 300, 450],
  );
  assert.equal(current?.shots[2]?.potted, undefined);
  for (const shot of final.shots) {
    assert.ok(shot.potted !== undefined && shot.potted > shot.at);
    const half = (shot.at + shot.potted) / 2;
    const pose = tablePose(screen, final, half, false);
    assert.equal(pose?.shot?.turn, shot.turn);
    assert.equal(pose?.aiming, undefined);
  }
  const old = rack(t, vault, 9);
  until(old, 14.3);
  assert.deepEqual(old.snapshot().show?.pinball?.shots, []);
});

void test('even the last possible catch-up burst pots all three once, in order', async (t) => {
  await initPhysics();
  const wreck = rack(t, [...vault.slice(0, 7), 1503, 1542, 1581]);
  const shooting = wreck.snapshot().show?.pinball;
  assert.ok(shooting?.shots[0]);
  assert.equal(shooting.shots[0].turn, 0);
  assert.equal(shooting.puntAt, undefined);
  until(wreck, 14.2);
  const complete = wreck.snapshot().show?.pinball;
  assert.ok(complete?.puntAt);
  let previous = 0;
  for (const shot of complete.shots) {
    assert.ok(shot.at > previous && shot.potted && shot.potted > shot.at);
    previous = shot.potted;
  }
  assert.ok(previous < complete.puntAt);
  assert.equal(complete.shots.length, 3);
  const bells = wreck.drain().map((e) => e.sound);
  assert.equal(bells.filter((s) => s === 'foley-cork').length, 3);
  assert.equal(bells.filter((s) => s === 'foley-raspberry').length, 0);
});

void test('the ninth answer never begs for an impossible tenth bounce', async (t) => {
  await initPhysics();
  for (const version of [9, 10]) {
    const { wreck } = drop({
      world: 'opera',
      version,
      seed: 457893,
      ability: 'honk',
      passives: ['rubber', 'ghostly', 'wings', 'beans'],
      finale: 'opera',
    });
    t.after(() => wreck.dispose());
    // The last paid bounce leaves less than one recovery before the shoe.
    for (const tick of [36, 545, 805, 870, 959, 1249, 1385, 1433, 1551]) {
      until(wreck, tick / 120);
      wreck.action('primary');
    }
    const before = wreck.snapshot();
    assert.equal(before.show?.bounces, 9);
    assert.equal(before.show?.duet?.second?.hit, true);
    if (version === 9) assert.match(before.caption, /ONE BOUNCE/);
    else {
      assert.doesNotMatch(before.caption, /BOUNCE/);
      assert.match(before.caption, /TEETH/);
    }
    until(wreck, 13.3);
    assert.equal(wreck.snapshot().show?.duet?.bite, undefined);
  }
});
