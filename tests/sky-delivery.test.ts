import { skyline } from '../lib/game/effects/motion/nuclear-motion';
import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { casting, Repertoire, type Playbill } from '../lib/game/acts/casting';
import { levelAudio } from '../lib/game/catalogue/audio-assets';
import { drop } from './support/landing';
import { until } from './support/encore';

const booksBlast = (bill: Playbill) =>
  bill.apex === 'cannon' || bill.opening === 'solar';

void test('Quick gets a sky delivery in its first two bookings, and never waits over four', () => {
  for (let i = 0; i < 256; i++) {
    const roster = new Repertoire();
    let gap = 0;
    for (let j = 0; j < 36; j++) {
      const bill = casting(
        roster.pick((Math.imul(i + 1, 0x134678a3) + j) >>> 0),
        0,
      );
      roster.played(bill);
      gap = booksBlast(bill) ? 0 : gap + 1;
      assert.ok(gap < (j < 2 ? 2 : 4), String([i, j, gap]));
    }
  }
});

void test('the real landing gets one recorded delivery without buying dynamite, never two', async (t) => {
  await initPhysics();
  for (const ability of ['honk', 'dynamite'] as const) {
    const { wreck, state } = drop({ ability });
    t.after(() => wreck.dispose());
    until(wreck, 7.35);
    const blasts = wreck
      .snapshot()
      .carnage?.cues.filter((c) => c.kind === 'nuclear');
    assert.equal(blasts?.length, 1);
    assert.equal(
      blasts?.[0]?.airmail,
      ability === 'dynamite' ? undefined : true,
    );
    assert.ok(
      levelAudio('farm', false, [ability], state.bill).includes('nuclear'),
    );
    assert.equal(
      levelAudio('farm', false, [ability]).includes('nuclear'),
      ability === 'dynamite',
    );
  }
});

void test('the blast still fills the sky at any camera scale, even while the leader outruns its origin', () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
    [667, 375],
  ] as const)
    for (const x of [0.038, 0.1, 0.8, 1.48]) {
      const world = { x: -16000 * x, y: 1800 * x, scale: { x } };
      const blast = skyline({ w, h, world }, 1.5, false);
      const center = blast.x * x + world.x;
      const floor = blast.y * x + world.y;
      assert.ok(center > w * 0.46 && center < w * 0.7);
      assert.ok(floor > h * 0.7 && floor < h);
      assert.ok(blast.scale * x * 620 > Math.min(w, h) * 0.75);
      assert.deepEqual(
        skyline({ w, h, world }, 1, true),
        skyline({ w, h, world }, 5, true),
      );
    }
});
