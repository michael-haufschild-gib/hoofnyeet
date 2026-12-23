import assert from 'node:assert/strict';
import test from 'node:test';
import { paradeSlot, STORM } from '../lib/game/acts/deluge';
import {
  ariaInhale,
  calls,
  dessert,
  highNote,
  LAST_BOUNCE,
  RISE,
} from '../lib/game/catalogue/encores/chorus';
import { initPhysics } from '../lib/game/crash';
import { operaPose } from '../lib/game/effects/opera/blocking';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { tumbleUntil, until } from './support/encore';

const shot = {
  w: 390,
  h: 745,
  top: 130,
  bottom: 705,
  x: 253,
  y: 589,
  zoom: 0.43,
};
const finales = [
  'opera',
  'surgery',
  'carriage',
  'invasion',
  'billiards',
] as const;

void test('the guests take six turns again without recutting the two sparse editions', () => {
  for (let seed = 0; seed < 256; seed++) {
    const count = (version: number) =>
      Array.from({ length: STORM.count }, (_, i) =>
        paradeSlot(seed, i, version),
      ).filter(Boolean).length;
    assert.equal(count(11), 6);
    assert.equal(count(8), 6);
    assert.ok(count(9) <= 3);
    assert.equal(count(10), count(9));
  }
});

void test('the curtain stays down through three accidents, including on a slowing unassisted run', async (t) => {
  await initPhysics();
  assert.ok(LAST_BOUNCE > STORM.start + STORM.gap * 2 + STORM.hit);
  for (const finale of finales) {
    const { wreck } = drop({ version: 11, seed: 136, finale });
    t.after(() => wreck.dispose());
    until(wreck, LAST_BOUNCE - STEP);
    assert.equal(wreck.snapshot().show?.curtain, undefined);
    assert.equal(
      wreck.drain().find((e) => e.sound === 'foley-aria'),
      undefined,
    );
    until(wreck, RISE + 0.1);
    const start = wreck.snapshot().show?.curtain;
    assert.ok(start !== undefined && start >= LAST_BOUNCE && start <= RISE);
    assert.equal(
      operaPose(shot, {}, start - STEP, false, true, false, start),
      undefined,
    );
    until(wreck, 14);
    assert.equal(wreck.snapshot().show?.curtain, start);
  }
});

void test('every long run gets one late solo with the pilot, two notes and a return bite, with no extra judgements or freezes', async (t) => {
  await initPhysics();
  for (const finale of finales) {
    const { wreck } = drop({ version: 11, seed: 136, finale });
    t.after(() => wreck.dispose());
    tumbleUntil(wreck, RISE - STEP);
    assert.equal(wreck.snapshot().show?.curtain, undefined);
    tumbleUntil(wreck, 14.1);
    const frame = wreck.snapshot();
    assert.equal(frame.show?.curtain, RISE);
    assert.equal(!!frame.show?.duet, finale === 'opera');
    const log = wreck.drain();
    const audible = log.filter((e) => e.sound === 'foley-aria');
    assert.deepEqual(
      audible.map((e) => e.value),
      [1, 2],
    );
    const strike = (name: string, at: number) => {
      const heard = log.filter(
        (e) => e.sound === name && Math.abs((e.time ?? 0) - at) < STEP + 1e-6,
      );
      assert.equal(heard.length, 1, name);
      assert.equal(heard[0]?.freeze, 0);
    };
    for (const note of calls) {
      const at = highNote(RISE, note.take);
      assert.equal(at, note.at);
      strike('foley-aria', ariaInhale(RISE, note.take));
      const pose = operaPose(
        shot,
        frame.show?.duet ?? {},
        at,
        false,
        true,
        false,
        RISE,
      );
      assert.ok(pose && pose.voice > 0.87 && pose.alpha > 0.91);
    }
    strike('squish', highNote(RISE, 1) + 0.45);
    strike('teethchomp', highNote(RISE, 2) + dessert.catch);
    strike('giblet-burp', highNote(RISE, 2) + dessert.burst);
  }
});
