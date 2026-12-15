import test from 'node:test';
import assert from 'node:assert/strict';
import { boostSpan, type Boost } from '../lib/game/catalogue/encores/banking';
import { jetPose } from '../lib/game/effects/motion/boost';

function paid(points: number): Boost {
  return { at: 4.62, points, bounces: 3, perfect: 2, chain: 3 };
}

void test('the jets follow exactly the spent fuel, not the most recent bounce', () => {
  const every = paid(500),
    jackpot = paid(27000);
  const age = 0.4;
  const early = jetPose(every, age, 340, 1, false);
  const late = jetPose(jackpot, age, 340, 1, false);
  if (!early || !late) assert.fail('Both fuel amounts must light the jet.');
  assert.ok(late.length > early.length);
  assert.ok(late.height > early.height);
  assert.equal(jetPose(every, -0.14, 230, 1, false), undefined);
  for (const boost of [every, jackpot]) {
    const end = boostSpan(boost.points);
    assert.ok(jetPose(boost, end - 0.06, 210, 0.55, false));
    assert.equal(jetPose(boost, end, 210, 1, false), undefined);
    assert.equal(jetPose(boost, end + 0.3, 210, 1, false), undefined);
  }
  assert.deepEqual(late, jetPose(jackpot, age, 340, 1, false));
});

void test('still mode retains a compact stationary receipt, older phones shade fewer pixels', () => {
  const boost = paid(18000);
  const full = jetPose(boost, 0.36, 560, 1, false);
  const lite = jetPose(boost, 0.36, 560, 0.35, false);
  const still = jetPose(boost, 0.36, 560, 1, true);
  if (!full || !lite || !still)
    assert.fail('Every graphics tier must reveal a boost.');
  assert.ok(lite.height * lite.length < full.height * full.length * 0.66);
  assert.ok(still.length < full.length);
  assert.equal(still.clock, 0);
  assert.deepEqual(still, jetPose(boost, 0.67, 560, 1, true));
  for (const room of [82, 110, 155, 190, 220, 339, 766, 1200]) {
    const frame = jetPose(boost, 0.31, room, 1, false);
    assert.ok(frame && frame.length <= room + 36);
    assert.ok(frame.height <= 202);
    assert.ok(frame.length / frame.height >= 1.6);
  }
});
