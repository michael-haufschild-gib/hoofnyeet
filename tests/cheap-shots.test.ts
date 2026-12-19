import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { automaticFinish, controlPair } from '../app/arcade/pads';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { brakeAt, ringAt } from '../lib/game/catalogue/encores/banking';
import { crashFace } from '../lib/game/equipment/expressions';
import { until } from './support/encore';
import { drop } from './support/landing';

function ring(t: TestContext, version = 10) {
  const { wreck: w, state } = drop({ version });
  t.after(() => w.dispose());
  const controls = () => {
    state.wreck = w.snapshot();
    return controlPair(state, false);
  };
  return { w, controls, state };
}

void test('between bounces both controls work without inventing charge or stealing a paid move', async (t) => {
  await initPhysics();
  const { w, controls, state } = ring(t);
  assert.equal(controls().secondary.disabled, false);
  assert.equal(controlPair(state, false, true).secondary.icon, 'angel');
  assert.equal(controls().secondary.label, 'FART');
  assert.equal(controls().primary.label, 'BOUNCE');
  assert.match(controls().primary.detail, /^0 ?\/ ?10/);
  assert.doesNotMatch(controls().primary.detail, /perfect/i);
  const birth = w.snapshot().show;
  w.action('secondary');
  const first = w.snapshot().show;
  assert.equal(first?.bank, birth?.bank);
  assert.equal(first?.antics?.gasAt, 0);
  assert.equal(birth?.antics?.gasAt, -10);
  assert.equal(w.drain().filter((e) => e.sound === 'hell-burp').length, 1);
  w.action('secondary');
  assert.equal(w.snapshot().show, first);
  assert.equal(w.drain().length, 0);
  w.action('primary');
  const one = w.snapshot().show;
  assert.equal(one?.bounces, 1);
  assert.equal(one?.bank?.pot, 1500);
  assert.equal(controls().primary.disabled, false);
  assert.equal(controls().primary.label, 'PUNCH');
  w.action('primary');
  assert.equal(w.snapshot().show, one);
  until(w, 0.13);
  w.action('primary');
  const punch = w.snapshot();
  assert.equal(punch.show?.bank, one?.bank);
  assert.equal(punch.show?.antics?.punchAt, punch.time);
  assert.equal(crashFace(punch, false, 10), 'bruisedGrit');
  assert.equal(w.drain().filter((e) => e.sound === 'donkey-punch').length, 1);
  until(w, 0.21);
  assert.equal(controls().secondary.hot, true);
  const quiet = controlPair(state, false, true).secondary;
  assert.equal(quiet.icon, 'special');
  assert.match(quiet.detail, /1,500.*speed/i);
  assert.equal(quiet.detail, controls().secondary.detail);
  assert.equal(quiet.alternatives?.[1].icon, 'angel');
  assert.equal(controls().secondary.alternatives?.[1].icon, 'fart');
  w.action('secondary');
  const spent = w.snapshot().show;
  assert.equal(spent?.bank?.paid, 1500);
  assert.equal(spent?.bank?.boosts?.length, 1);
  assert.equal(spent?.antics?.switches, 2);
  assert.equal(spent?.antics?.gasAt, 0);
  assert.equal(controls().secondary.label, 'FART');
  assert.equal(controls().secondary.hot, false);
  assert.equal(one?.bank?.pot, 1500);
  assert.equal(first?.antics?.switches, 0);
});

void test('the cheek and jaw fly opposite ways. Neither can tow the driver, postpone the boot or spend fake money', async (t) => {
  await initPhysics();
  const left = ring(t).w;
  const right = ring(t).w;
  const base = ring(t).w;
  const heads = [left, right, base];
  for (const w of heads) {
    until(w, 1.25);
    w.action('primary');
    until(w, 1.46);
    w.action('secondary');
    until(w, 1.77);
  }
  left.action('primary');
  right.action('secondary');
  assert.equal(crashFace(right.snapshot(), false, 10), 'bruisedRoar');
  for (const w of heads) until(w, 1.87);
  assert.ok(left.head.translation().x - right.head.translation().x > 0.7);
  assert.ok(Math.abs(left.head.rotation() - right.head.rotation()) > 0.46);
  for (const w of [left, right]) {
    assert.deepEqual(w.focus.translation(), base.focus.translation());
    assert.deepEqual(w.snapshot().show?.bank, base.snapshot().show?.bank);
    assert.equal(w.snapshot().bossHits, base.snapshot().bossHits);
  }
});

void test('pounding both thumbs through the final act keeps a voice until the boot, then stops for good', async (t) => {
  await initPhysics();
  const { w, state, controls } = ring(t);
  let pile = 0;
  let sounds = 0;
  let through = 0;
  for (let i = 0; i < 24 / STEP; i++) {
    if (i % 4 === 0) {
      const { primary, secondary } = controls();
      if (state.wreck?.show?.stomp) {
        assert.equal(automaticFinish(state), true);
        assert.equal(primary.disabled, true);
        assert.equal(secondary.disabled, true);
        const sealed = w.snapshot().show;
        w.action('primary');
        w.action('secondary');
        assert.equal(w.snapshot().show, sealed);
        through++;
      } else {
        assert.equal(automaticFinish(state), false);
        assert.equal(primary.disabled, false);
        assert.equal(secondary.disabled, false);
        if (w.elapsed > brakeAt(state.wreck?.show?.bank)) pile++;
        w.action('primary');
        w.action('secondary');
      }
      if (w.snapshot().settled) break;
    }
    w.step(STEP);
    sounds += w
      .drain()
      .filter(
        (e) => e.sound === 'donkey-punch' || e.sound === 'hell-burp',
      ).length;
  }
  const frame = w.snapshot();
  assert.equal(frame.settled, true);
  assert.equal(frame.show?.bounces, 10);
  assert.equal(frame.show?.perfect, 10);
  assert.equal(frame.show?.bank?.boosts?.length, 10);
  assert.ok(pile > 25);
  assert.ok(through >= 18);
  assert.ok(
    sounds > 5 && sounds < 100,
    `heard ${sounds} for ${frame.time} seconds`,
  );
  assert.ok((frame.show?.stomp?.strike?.points ?? 0) > 0);
  assert.ok(w.pieces.size <= 80);
});

void test('older attempts keep charged-only controls and never generate cheap shots', async (t) => {
  await initPhysics();
  for (const v of [8, 9]) {
    const { w, controls } = ring(t, v);
    assert.equal(controls().secondary.disabled, true);
    w.action('primary');
    const paid = w.snapshot().show;
    w.action('primary');
    w.action('secondary');
    assert.equal(w.snapshot().show, paid);
    assert.equal(paid?.antics, undefined);
    assert.equal(controls().primary.disabled, true);
    assert.equal(controls().secondary.disabled, true);
  }
});

void test('both lit pads spend only the old POGO and keep the promised bounce in either press order', async (t) => {
  await initPhysics();
  const orders = [
    ['primary', 'secondary'],
    ['secondary', 'primary'],
  ] as const;
  for (const [first, second] of orders) {
    const { w, controls } = ring(t);
    w.action('primary');
    until(w, 332 * STEP);
    const offer = controls();
    assert.equal(offer.primary.label, 'BOUNCE');
    assert.equal(offer.secondary.label, 'POGO');
    assert.match(offer.secondary.detail, /1,500/);
    const before = w.snapshot().show;
    w.drain();
    w.action(first);
    const one = w.snapshot().show;
    if (first === 'primary') assert.equal(one?.bank?.pot, 4500);
    else assert.equal(one?.bank?.paid, 1500);
    w.action(first);
    w.action(second);
    const paired = w.snapshot().show;
    assert.deepEqual(paired?.bank?.boosts, [
      { at: w.elapsed, points: 1500, chain: 1, bounces: 1, perfect: 1 },
    ]);
    assert.equal(paired?.bank?.paid, 1500);
    assert.equal(paired?.bank?.pot, 3000);
    assert.equal(paired?.bank?.last?.points, 3000);
    assert.equal(paired?.bank?.chain, 1);
    assert.equal(paired?.bounces, 2);
    assert.equal(paired?.calls, 2);
    assert.equal(paired?.antics?.farts, 0);
    assert.equal(paired?.antics?.switches, 2);
    assert.equal(paired?.link?.fired, undefined);
    assert.equal(controls().secondary.label, 'FART');
    const sounds = w.drain();
    assert.deepEqual(
      sounds.filter((e) => e.sound === 'pig-turbo').map((e) => e.value),
      [1500],
    );
    assert.equal(sounds.filter((e) => e.sound === 'boing').length, 1);
    assert.equal(sounds.filter((e) => e.sound === 'whoop').length, 1);
    assert.ok(!sounds.some((e) => e.sound === 'hell-burp'));
    w.action(first);
    w.action(second);
    assert.equal(w.snapshot().show, paired);
    assert.equal(w.drain().length, 0);
    assert.equal(before?.bank?.pot, 1500);
    assert.equal(before?.bank?.paid, undefined);
    assert.equal(one?.bank?.pot, first === 'primary' ? 4500 : 0);
    until(w, 351 * STEP);
    assert.equal(controls().secondary.label, 'FART');
    until(w, 352 * STEP);
    const recharged = controls().secondary;
    assert.equal(recharged.label, 'POGO');
    assert.match(recharged.detail, /3,000/);
    w.action('secondary');
    assert.equal(w.snapshot().show?.bank?.paid, 4500);
    assert.equal(w.snapshot().show?.bank?.pot, 0);
  }
});

void test('a two-thumb spend keeps the old link, chain bonuses and every previous payment', async (t) => {
  await initPhysics();
  for (const press of ['LR', 'RL']) {
    const { wreck: w } = drop({
      version: 10,
      catches: 0,
      passives: ['auditor', 'valve', 'rat'],
    });
    t.after(() => w.dispose());
    w.action('primary');
    until(w, 0.2);
    w.action('secondary');
    for (const at of [2.2, 3.4, 5.2]) {
      until(w, at);
      w.action('primary');
    }
    until(w, 5.65);
    const before = w.snapshot();
    assert.equal(before.show?.bank?.pot, 6000);
    w.drain();
    for (const hand of press + press)
      w.action(hand === 'L' ? 'primary' : 'secondary');
    const after = w.snapshot();
    assert.deepEqual(
      after.show?.bank?.boosts?.map((b) => [b.points, b.chain, b.bounces]),
      [
        [1000, 1, 1],
        [6000, 3, 4],
      ],
    );
    assert.equal(after.show?.bank?.paid, 7000);
    assert.equal(after.show?.bank?.pot, 4000);
    assert.equal(after.show?.link?.streak, 1);
    assert.equal(after.show?.link?.fired, undefined);
    assert.equal(after.havoc - before.havoc, 8000);
    assert.deepEqual(
      after.gearCues
        ?.slice(before.gearCues?.length)
        .map((c) => [c.item, c.points]),
      [
        ['auditor', 400],
        ['valve', 1500],
      ],
    );
    assert.equal(w.drain().filter((e) => e.sound === 'coin').length, 1);
  }
});

void test('the next tick, a first bounce and both automatic jets keep their original fresh-fuel lock', async (t) => {
  await initPhysics();
  const { w, controls } = ring(t);
  w.action('primary');
  w.action('secondary');
  assert.equal(w.snapshot().show?.bank?.paid, undefined);
  assert.equal(w.snapshot().show?.antics?.farts, 1);
  until(w, ringAt(1));
  w.action('primary');
  w.step(STEP);
  assert.equal(controls().secondary.label, 'FART');
  w.action('secondary');
  assert.equal(w.snapshot().show?.bank?.pot, 4500);
  assert.equal(w.snapshot().show?.bank?.paid, undefined);
  for (let i = 2; i < 10; i++) {
    until(w, ringAt(i));
    w.drain();
    w.action('primary');
    if (i !== 5 && i !== 9) continue;
    const auto = w.snapshot().show?.bank;
    assert.equal(auto?.pot, 0);
    assert.equal(auto?.boosts?.at(-1)?.bounces, i + 1);
    w.action('secondary');
    w.action('secondary');
    assert.equal(w.snapshot().show?.bank, auto);
    const sounds = w.drain();
    assert.equal(sounds.filter((e) => e.sound === 'pig-turbo').length, 1);
    assert.equal(sounds.filter((e) => e.sound === 'boing').length, 0);
  }
});
