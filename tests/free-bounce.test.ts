import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { bankCue, RINGS, ringAt } from '../lib/game/catalogue/encores/banking';
import { drop } from './support/landing';
import { until } from './support/encore';
import { readyAction } from '../app/arcade/in-field/prompt';
import { padClock } from '../app/arcade/in-field/pad-clock';
import { controlPair } from '../app/arcade/pads';

void test('a bounce stays ready, is always perfect and never shows an aiming rail', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({});
  t.after(() => wreck.dispose());
  for (const [index, at] of [
    0.3, 4.07, 4.48, 6.2, 7.68, 8.38, 9.15, 10.81, 11.33, 12.9,
  ].entries()) {
    until(wreck, at);
    state.wreck = wreck.snapshot();
    const before = state.wreck.show?.bank;
    if (!before) assert.fail('Expected a live bank');
    assert.equal(before.untimed, true);
    const detail = controlPair(state, true).primary.detail;
    assert.equal(detail.split('/')[0]?.trim(), String(index));
    assert.equal(padClock(state), undefined);
    assert.equal(readyAction(state), 'primary');
    assert.equal(bankCue(before, wreck.elapsed)?.perfect, true);
    wreck.action('primary');
    const shot = wreck.snapshot().show;
    assert.equal(shot?.bounces, index + 1);
    assert.equal(shot?.perfect, index + 1);
    const fired = shot?.bank?.boosts !== before.boosts;
    assert.equal(detail.endsWith('+ BOOST!'), fired, detail);
    if (!fired) assert.ok(detail.endsWith(before.pot ? 'Stack it!' : 'Go!'));
    assert.equal(shot?.bank?.last?.grade, 'perfect');
    assert.equal(shot?.bank?.lost, undefined);
    if (index === 0) {
      wreck.action('primary');
      assert.equal(wreck.snapshot().show?.bounces, 1);
    }
  }
  const last = wreck.snapshot().show?.bank;
  assert.equal(last?.state, 'banked');
  assert.deepEqual(
    last?.boosts?.map((b) => b.chain),
    [6, 4],
  );
  until(wreck, 13.22);
  assert.equal(wreck.snapshot().show?.stomp, undefined);
  until(wreck, 16.6);
  assert.ok(wreck.snapshot().show?.stomp?.strike);
});

void test('looking away preserves every point and automatically pays leftover fuel before the shoe', async (t) => {
  await initPhysics();
  const { wreck } = drop({ catches: 0 });
  t.after(() => wreck.dispose());
  until(wreck, 1.01);
  wreck.action('primary');
  until(wreck, 8.78);
  const before = wreck.snapshot().show?.bank;
  assert.equal(before?.pot, 1000);
  wreck.action('primary');
  const points = wreck.snapshot().show?.bank?.pot;
  assert.equal(points, 3000);
  until(wreck, ringAt(RINGS.count - 1) + 0.34);
  const end = wreck.snapshot().show;
  assert.equal(end?.bank?.paid, points);
  assert.equal(end?.bank?.pot, 0);
  assert.equal(end?.bank?.lost, undefined);
  assert.equal(end?.bank?.boosts?.length, 1);
  assert.equal(end?.bank?.boosts?.[0]?.bounces, 2);
  assert.equal(end?.bank?.boosts?.[0]?.perfect, 2);
  assert.equal(end?.stomp, undefined);
  until(wreck, 17);
  assert.ok(wreck.snapshot().show?.stomp?.strike);
});
