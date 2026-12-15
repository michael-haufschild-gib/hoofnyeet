import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import {
  jumpLink,
  lift,
  plant,
  spendLink,
} from '../lib/game/catalogue/encores/link';
import { RINGS, ringAt } from '../lib/game/catalogue/encores/banking';
import { drop } from './support/landing';

void test('a sliding or descending body can spring off the ground, a high or departing one cannot', () => {
  assert.equal(plant(0.35, 0), true);
  assert.equal(plant(1.81, 10), true);
  assert.equal(plant(1.81, 2), false);
  assert.equal(plant(0.31, -14), false);
  assert.equal(plant(17, 84), false);
});

void test('an upstroke survives a late frame and remembers consecutive links without mutating old receipts', () => {
  for (const delay of [0.34, 0.45, 0.55]) assert.equal(lift(delay), 1);
  assert.equal(lift(0.18), 0);
  assert.equal(lift(1.03), 0);
  const ready = jumpLink(undefined, 0.26, true);
  const pair = spendLink(ready, 0.69);
  assert.equal(pair.streak, 1);
  assert.equal(ready.fired, undefined);
  assert.equal(spendLink(pair, 0.71), pair);
  const twice = spendLink(jumpLink(pair, 1.2, false), 1.61);
  const late = spendLink(jumpLink(twice, 2.47, true), 3.38);
  assert.equal(twice.streak, 2);
  assert.equal(late.best, 2);
  assert.equal(late.total, 2);
  assert.equal(late.catches, 2);
  assert.equal(late.streak, 0);
});

function measure(gap: number, version = 9) {
  const { wreck: w } = drop({
    speed: 310,
    seed: 730,
    version,
    quality: 0.94,
    ability: 'honk',
  });
  const start = w.snapshot();
  let delay = 0,
    beat = 0;
  try {
    for (let i = 0; i < 22 / STEP; i++) {
      if (i * STEP >= delay && beat < RINGS.count) {
        w.action('primary');
        beat++;
        delay = ringAt(beat) - RINGS.approach + 0.055;
      }
      w.step(STEP);
      if (i % 6 !== 5) continue;
      const f = w.snapshot();
      const b = f.show?.bank;
      if (b?.pot && b.last && f.time - b.last.at >= gap) {
        w.action('secondary');
        w.action('secondary');
      }
      if (f.settled)
        return { distance: f.focusX - start.focusX, show: f.show, at: f.time };
    }
    assert.fail('finale failed to land');
  } finally {
    w.dispose();
  }
}

void test('rolling into a power beats mashing exactly the same set of moves and still ends under the boot', async () => {
  await initPhysics();
  const snap = measure(0.16);
  const linked = measure(0.396);
  const old = measure(0.396, 8);
  assert.equal(old.show?.link, undefined);
  for (const run of [snap, linked]) {
    const result = run.show;
    assert.ok(result?.stomp?.strike);
    assert.equal(result.perfect, RINGS.count);
    assert.equal(result.bank?.boosts?.length, 10);
    assert.ok(result.stomp.at - (result.bank?.closedAt ?? Infinity) > 3.5);
    assert.ok(run.at - result.stomp.strike.at >= 1);
  }
  assert.equal(linked.show?.link?.best, 8);
  assert.equal(snap.show?.link?.best, 0);
  assert.ok(linked.distance > 1.16 * snap.distance, 'actual ground covered');
});
