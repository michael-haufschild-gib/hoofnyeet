import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { modifiers } from '../lib/game/content';
import { boostSpan } from '../lib/game/catalogue/encores/banking';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { STEP, applyCrashFrame, createGame } from '../lib/game/simulation';
import { until, untilGold } from './support/encore';
import { drop } from './support/landing';

function receipt(wreck: CrashWorld) {
  const show = wreck.snapshot().show;
  if (!show?.bank) assert.fail('No live bounce game on landing');
  return show.bank;
}

function end(wreck: CrashWorld) {
  for (let tick = 0; tick < 2040; tick++) {
    if (wreck.snapshot().settled) return wreck.elapsed;
    wreck.step(STEP);
  }
  assert.fail('The crash kept playing after all the choices were gone');
}

void test('an unattended landing keeps every charge available through the finale and gets a physical stomp without waiting for a sleeping pile', async (t) => {
  await initPhysics();
  const { wreck, state } = drop();
  t.after(() => wreck.dispose());
  const at = end(wreck);
  assert.ok(at > 14 && at < 16.5, 'decision clock ended at ' + at);
  const result = receipt(wreck);
  assert.equal(result.state, 'bust');
  assert.equal(result.turn, 0);
  assert.equal(result.last, undefined);
  assert.equal(result.lost, undefined);
  assert.ok(wreck.snapshot().show?.stomp?.strike);
  assert.equal(result.pot, 0);
  state.phaseTime = at;
  applyCrashFrame(state, wreck.snapshot());
  assert.equal(state.phase, 'results');
  assert.ok(state.distance >= 404);
});

void test('each clean tap produces one bounce plus exactly one crew delivery and a boost that keeps the run moving', async (t) => {
  await initPhysics();
  const { wreck } = drop();
  t.after(() => wreck.dispose());
  until(wreck, 1);
  const before = wreck.snapshot();
  assert.equal(before.abilityReady, false, 'the spring deploys on landing');
  assert.equal(before.show?.calls, 0);
  assert.equal(before.kicks, 0);
  until(wreck, 1.62);
  wreck.action('primary');
  const first = wreck.snapshot();
  const prize = receipt(wreck);
  assert.equal(first.show?.bounces, 1);
  assert.equal(first.show?.perfect, 1);
  assert.equal(first.show?.calls, 1);
  assert.equal(first.show?.waiting.length, 1);
  assert.ok((first.velocityY ?? 0) < -250);
  assert.ok(prize.pot >= 1000);
  assert.equal(prize.turn, 1);
  assert.equal(prize.state, 'live');
  wreck.action('primary');
  wreck.action('secondary');
  assert.deepEqual(
    receipt(wreck),
    prize,
    'no double spend with a second finger',
  );
  until(wreck, 2.18);
  const was = wreck.snapshot();
  wreck.action('secondary');
  const paid = wreck.snapshot();
  assert.equal(receipt(wreck).state, 'live', 'BOOST never ends the run');
  assert.equal(receipt(wreck).paid, prize.pot);
  assert.equal(receipt(wreck).pot, 0);
  assert.equal(receipt(wreck).chain, 0);
  assert.equal(receipt(wreck).boosts?.[0]?.bounces, 1);
  assert.equal(paid.havoc - was.havoc, prize.pot);
  assert.ok((paid.velocityX ?? 0) > Math.max(1450, was.velocityX ?? 0));
  assert.equal(paid.show?.stomp, undefined);
  for (let i = 0; i < 4; i++) wreck.action('secondary');
  assert.equal(wreck.snapshot().havoc, paid.havoc);
  assert.equal(
    first.show?.bank?.state,
    'live',
    'earlier film frames must stay live',
  );
  assert.equal(before.show?.waiting.length, 2);
  until(wreck, 2.78);
  assert.ok(wreck.snapshot().focusX > was.focusX + 720);
  wreck.action('primary');
  assert.equal(
    receipt(wreck).pot,
    prize.pot,
    'boost resets only the current multiplier',
  );
  assert.equal(wreck.snapshot().show?.bounces, 2);
  assert.ok(end(wreck) > 14);
  assert.equal(receipt(wreck).lost, undefined);
  assert.equal(
    receipt(wreck).paid,
    2 * prize.pot,
    'the finish pays the remaining fuel after an earlier boost',
  );
});

void test('early, double and delayed taps preserve the full pot and each eligible delivery', async (t) => {
  await initPhysics();
  const { wreck } = drop();
  t.after(() => wreck.dispose());
  until(wreck, 1.05);
  wreck.action('primary');
  const first = receipt(wreck);
  assert.equal(first.last?.grade, 'perfect');
  assert.equal(first.pot, 1500);
  assert.equal(wreck.snapshot().show?.calls, 1);
  until(wreck, 1.81);
  wreck.action('primary');
  assert.equal(receipt(wreck), first);
  until(wreck, 4.18);
  wreck.action('primary');
  const second = receipt(wreck);
  assert.equal(second.pot, 4500);
  assert.equal(second.chain, 2);
  assert.equal(second.lost, undefined);
  assert.equal(wreck.snapshot().show?.calls, 2);
  const havoc = wreck.snapshot().havoc;
  wreck.action('primary');
  wreck.action('secondary');
  assert.equal(wreck.snapshot().havoc, havoc);
  assert.equal(receipt(wreck).boosts, undefined);
  assert.ok(end(wreck) > 14);
  assert.equal(receipt(wreck).boosts?.length, 1);
  assert.equal(receipt(wreck).paid, 4500);
  assert.equal(receipt(wreck).state, 'banked');
});

void test('the sixth hit banks automatically with an actual finish, even in lunar gravity', async (t) => {
  await initPhysics();
  const { wreck } = drop({ world: 'moon', ability: 'dynamite', catches: 4 });
  t.after(() => wreck.dispose());
  const prizes: number[] = [];
  for (let i = 0; i < 6; i++) {
    untilGold(wreck, i);
    wreck.action('primary');
    const active = receipt(wreck);
    assert.equal(active.state, 'live');
    assert.equal(active.turn, i + 1);
    const payout = active.pot + (active.paid ?? 0);
    assert.ok(payout > (prizes.at(-1) ?? 0));
    prizes.push(payout);
  }
  const show = wreck.snapshot().show;
  assert.equal(show?.bounces, 6);
  assert.equal(show?.perfect, 6);
  assert.equal(show?.volunteers, 2);
  assert.equal(show?.calls, 6, 'both volunteers deliver immediately');
  const jackpot = receipt(wreck);
  assert.ok((jackpot.paid ?? 0) > 18000);
  assert.equal(jackpot.pot, 0);
  assert.equal(jackpot.boosts?.[0]?.bounces, 6);
  assert.equal(jackpot.boosts?.[0]?.perfect, 6);
  assert.equal(jackpot.boosts?.[0]?.chain, 6);
  assert.ok((wreck.snapshot().velocityX ?? 0) > 3200);
  const finalStart = wreck.snapshot().focusX;
  const seconds = end(wreck);
  assert.ok(seconds > 14 && seconds < 16.5);
  assert.ok(wreck.snapshot().show?.stomp?.strike);
  assert.ok(wreck.snapshot().focusX > finalStart + 2900);
  assert.equal(receipt(wreck).paid, jackpot.paid);
});

void test('an archived v7 challenge keeps the three kicks and seven-beat endgame', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 7 });
  t.after(() => wreck.dispose());
  assert.equal(wreck.snapshot().kicks, 3);
  assert.match(wreck.snapshot().caption, /THREE KICKS/);
  assert.equal(wreck.snapshot().abilityReady, true);
  until(wreck, 9);
  const still = wreck.snapshot();
  assert.equal(still.settled, false);
  assert.equal(still.show?.perfect, 0);
});

void test('a v7 Ghostly rider gets four advertised kicks before BOUNCE', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 7, passives: ['ghostly'] });
  t.after(() => wreck.dispose());
  const opening = wreck.snapshot();
  assert.equal(opening.kicks, 4);
  assert.match(opening.caption, /FOUR KICKS/);
  for (let n = 0; n < 4; n++) {
    until(wreck, n * 0.4);
    wreck.action('primary');
  }
  assert.equal(wreck.snapshot().kicks, 0);
  assert.equal(wreck.snapshot().show?.lastTap, undefined);
  until(wreck, 1.6);
  wreck.action('primary');
  assert.equal(wreck.snapshot().show?.lastTap?.grade, 'early');
  assert.equal(opening.kicks, 4);
  assert.match(opening.caption, /FOUR KICKS/);
});

void test('Royal Flush never advertises missing kicks before the spout', async (t) => {
  await initPhysics();
  for (const version of [9, 10]) {
    const { wreck } = drop({ version, ability: 'flush' });
    t.after(() => wreck.dispose());
    const opening = wreck.snapshot();
    assert.equal(opening.kicks, 0);
    assert.doesNotMatch(opening.caption, /KICK/);
    until(wreck, 0.73);
    assert.match(wreck.snapshot().caption, /TOILET/);
  }
});

// Farm Daily, 2026-12-21, first route, 15 Hz. The last flying volunteer
// catches the descending torso twice, long before either reaches the floor.
function crowdedCarriage() {
  const seed = 2323689415;
  const equipment = ['rubber', 'blackhole'];
  let crew = boardingOrder('farm', seed);
  for (let i = 0; i < 3; i++) crew = passGate(crew, untilGate(i, 0), true, 0.5);
  const state = createGame();
  Object.assign(state, {
    contentVersion: 8,
    seed,
    crew,
    equipment,
    mod: modifiers(equipment),
    ability: 'blackhole',
    bill: { opening: 'saucer', apex: 'shoal', finale: 'carriage' },
    phase: 'landing',
    landing: 'accordion',
    launched: true,
    reactive: true,
    boss: true,
    disaster: 2,
    impactX: 8352.514,
    vx: 1267,
    vy: 265.158275,
  });
  return new CrashWorld(state);
}

void test('a passenger slowing the final dive still leaves time for one physical landing and no second payout', async (t) => {
  await initPhysics();
  const wreck = crowdedCarriage();
  t.after(() => wreck.dispose());
  for (const tick of [197, 333, 485, 629, 733, 909]) {
    until(wreck, tick * STEP);
    wreck.action('primary');
  }
  assert.equal(wreck.snapshot().show?.perfect, 6);
  const burst = receipt(wreck).boosts?.[0];
  if (!burst) assert.fail('Missing automatic sixth charge');
  const burnout = burst.at + boostSpan(burst.points);
  until(wreck, burnout - STEP);
  assert.equal(wreck.snapshot().show?.stomp, undefined);
  for (let i = 6; i < 10; i++) {
    untilGold(wreck, i);
    wreck.action('primary');
  }
  const last = receipt(wreck).boosts?.[1];
  if (!last) assert.fail('Missing final charge');
  const finalBurn = last.at + boostSpan(last.points);
  until(wreck, finalBurn - STEP);
  const falling = wreck.snapshot();
  assert.ok(falling.focusY < -200);
  assert.equal(falling.show?.stomp?.strike, undefined);
  const settled = end(wreck);
  const final = wreck.snapshot();
  const dive = final.show?.stomp;
  if (!dive?.strike) assert.fail('Settled without a physical landing');
  assert.ok(dive.at >= finalBurn && dive.at <= finalBurn + STEP);
  assert.ok(settled - dive.at <= 1.88 + STEP);
  assert.ok(settled - dive.strike.at >= 0.78);
  assert.equal(dive.strike.points, burst.points + last.points);
  assert.equal(receipt(wreck).paid, burst.points + last.points);
  assert.equal(wreck.drain().filter((e) => e.sound === 'wallop').length, 1);
});
