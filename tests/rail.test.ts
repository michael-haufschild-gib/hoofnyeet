import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coursePattern,
  ringFraction,
  aimAt,
  ringAt,
  RINGS,
  strikeZone,
} from '../lib/game/catalogue/encores/rail';
import {
  bankCue,
  canBank,
  wager,
  type Bank,
} from '../lib/game/catalogue/encores/banking';
import { rollZones, centreShot } from '../lib/game/crew/flight';
import { rollWindow, GATE } from '../lib/game/catalogue/crew';
import { handAngle } from '../lib/game/crew/roll-dial';
import { PHYSICS, createGame, STEP } from '../lib/game/game-state';

const receipt = { bounces: 3, perfect: 3, waiting: [] };

function casebook(pattern: number, chain: number): Bank {
  return {
    pattern,
    chain,
    turn: chain,
    state: 'live',
    pot: 500 * chain * (chain + 1),
  };
}

void test('all twelve charge patterns sit inside the stripe and force a change of timing', () => {
  const masks = new Set(
    Array.from({ length: 512 }, (_, i) => coursePattern(i)),
  );
  assert.equal(masks.size, 12);
  for (const pattern of masks) {
    let low = -Infinity,
      high = Infinity;
    for (let turn = 1; turn < 6; turn++) {
      const bank = casebook(pattern, turn);
      const t = ringAt(turn);
      const { center, start, end, gold } = strikeZone(bank);
      assert.ok(start >= -RINGS.green && end <= RINGS.green);
      assert.ok(center - gold >= start && center + gold <= end);
      assert.equal(aimAt(bank), t + center);
      const l = ringFraction(start),
        r = ringFraction(end);
      assert.ok(l >= 0 && r <= 1 && r - l >= 0.241);
      assert.ok(!bankCue(bank, t + start - STEP / 2)?.open);
      assert.equal(bankCue(bank, t + start)?.open, true);
      assert.equal(bankCue(bank, t + end)?.open, true);
      assert.equal(bankCue(bank, t + end + STEP / 2), null);
      for (const at of [center - gold, center, center + gold])
        assert.equal(bankCue(bank, t + at)?.perfect, true);
      low = Math.max(low, start);
      high = Math.min(high, end);
    }
    assert.ok(low > high, 'a single fixed interval cannot win every green');
  }
});

void test('an early boost restores centre and a late boost never snatches a live star away', () => {
  for (const pattern of [2, 13])
    for (let chain = 2; chain <= 5; chain++) {
      const bank = casebook(pattern, chain);
      const hit = aimAt(bank),
        zone = strikeZone(bank),
        time = ringAt(chain);
      const pre = wager(bank, time - 0.783, 'secondary', receipt);
      assert.equal(aimAt(pre), time);
      for (const at of [hit - zone.gold, hit, hit + zone.gold]) {
        assert.equal(canBank(bank, at), true);
        const paid = wager(bank, at, 'secondary', receipt);
        assert.equal(paid.pot, 0);
        assert.equal(aimAt(paid), hit);
        assert.equal(bankCue(paid, at)?.perfect, true);
        assert.ok(
          strikeZone(paid).start <= zone.start &&
            strikeZone(paid).end >= zone.end,
        );
        const tap = wager(paid, at, 'primary', receipt);
        assert.equal(tap.last?.grade, 'perfect');
        assert.equal(strikeZone(tap).center, 0);
      }
    }
});

void test('the air clock uses the exact simulation ticks for both normal and acrobat rolls', () => {
  const s = createGame();
  for (const flip of [0.75, 1]) {
    s.mod.flip = flip;
    const duration = PHYSICS.flipTime * flip;
    const { green, goldStart, goldEnd } = rollZones(duration);
    for (let i = 0; i <= 720; i++) {
      const until = GATE.warning - i / 500;
      const angle = handAngle(until);
      assert.equal(
        angle >= handAngle(green) && until >= -GATE.grace,
        rollWindow(until, duration),
      );
      assert.equal(
        angle >= handAngle(goldStart) && angle < handAngle(goldEnd),
        centreShot(s, until),
      );
    }
  }
});
