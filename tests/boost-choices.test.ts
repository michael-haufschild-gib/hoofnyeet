import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCrashFrame, STEP } from '../lib/game/simulation';
import { initPhysics } from '../lib/game/crash';
import {
  RINGS,
  ringAt,
  bankCue,
  type Bank,
} from '../lib/game/catalogue/encores/banking';
import { drop } from './support/landing';

function play(interval: number, aiming = true, catches = 4) {
  const { wreck, state } = drop({ catches });
  try {
    let next = ringAt(0);
    let peak = 0;
    let spend = Infinity;
    let i = 0;
    let bank: Bank | undefined;
    while (wreck.elapsed < 16.6) {
      if (wreck.elapsed + 1e-6 >= next && i < RINGS.count) {
        wreck.action('primary');
        i++;
        bank = wreck.snapshot().show?.bank;
        if (!bank) assert.fail('missing receipt');
        const until = bankCue(bank, wreck.elapsed)?.until;
        next =
          aiming && until !== undefined ? wreck.elapsed + until : ringAt(i);
        if (i % interval === 0) spend = wreck.elapsed + 0.35;
      }
      if (wreck.elapsed + 1e-6 >= spend) {
        wreck.action('secondary');
        spend = Infinity;
      }
      wreck.step(STEP);
      const frame = wreck.snapshot();
      applyCrashFrame(state, frame);
      peak = Math.max(peak, frame.velocityX ?? 0);
      if (frame.settled) break;
    }
    assert.equal(state.wreck?.settled, true);
    const show = state.wreck?.show;
    const exhaust = wreck.drain().filter((e) => e.sound === 'pig-turbo');
    assert.deepEqual(
      exhaust.map((e) => e.value),
      show?.bank?.boosts?.map((b) => b.points) ?? [],
    );
    return {
      metres: state.distance,
      havoc: state.havoc,
      peak,
      perfect: show?.perfect,
      bank: show?.bank,
    };
  } finally {
    wreck.dispose();
  }
}

void test('a steady and a reactive player both get ten perfect bounces on the same route', async () => {
  await initPhysics();
  const steady = play(6, false, 0),
    firstChance = play(6, true, 0);
  for (const earned of [steady, firstChance]) {
    assert.equal(earned.perfect, 10);
    assert.equal(earned.bank?.lost, undefined);
    assert.equal(earned.bank?.paid, 31000);
    assert.equal(earned.bank?.state, 'banked');
    assert.deepEqual(
      earned.bank?.boosts?.map((b) => b.chain),
      [6, 4],
    );
  }
});

void test('frequent boosts win distance and a saved jackpot wins peak speed and havoc', async () => {
  await initPhysics();
  const often = play(1),
    hold = play(6);
  assert.equal(often.perfect, 10);
  assert.equal(hold.perfect, 10);
  assert.ok(
    often.metres > hold.metres * 1.1,
    [often.metres, hold.metres].join(' vs '),
  );
  assert.ok(hold.peak > often.peak * 1.35);
  assert.ok(hold.havoc > often.havoc * 1.7);
});

void test('four riders earn half again on each loaded ring, including gold and chains', async () => {
  await initPhysics();
  const ace = play(6);
  assert.equal(ace.bank?.paid, 36000);
  assert.equal(play(1).bank?.paid, 12000);
});
