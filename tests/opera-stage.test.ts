import assert from 'node:assert/strict';
import test from 'node:test';
import { type Duet } from '../lib/game/catalogue/crash-show';
import { operaPose, platePose } from '../lib/game/effects/opera/blocking';

function lens(w: number, h: number, top: number) {
  return { w, h, top, bottom: h - 40, x: w * 0.65, y: h * 0.79, zoom: w / 900 };
}
const phone = lens(390, 745, 130);
const first = { at: 10.4, hit: true };
const second = { at: 11.8, hit: true };
const won: Duet = {
  first,
  second,
  bite: { at: 12.9, x: 31, y: -78, bodyId: 5 },
};

function show(duet: Duet, time: number, reduced = false, shot = phone) {
  const p = operaPose(shot, duet, time, reduced);
  if (!p) assert.fail('Missing singer');
  return p;
}

void test('the leading lady fills the sky, clear of both controls, in four aspect ratios', () => {
  for (const shot of [
    phone,
    lens(320, 456, 112),
    lens(667, 314, 76),
    lens(1280, 632, 93),
  ]) {
    for (const time of [9.92, 10.4, 11.15, 11.8, 12.9]) {
      const p = show({}, time, false, shot);
      const { x, y, size } = p;
      const span = shot.bottom - shot.top;
      assert.equal(size >= Math.min(span, shot.w) * 0.48, true);
      assert.equal(y - size * 0.5 >= shot.top - 1, true);
      assert.equal(y + size * 0.5 < shot.bottom, true);
      assert.equal(x - size * 0.5 > 0 && x + size * 0.5 < shot.w, true);
      assert.equal(Math.hypot(shot.x - x, shot.y - y) > size * 0.54, true);
    }
  }
});

void test('the mouth moves on both recorded notes, the eyes wince at a flat reply, and no pose leaks into old films', () => {
  assert.equal(operaPose(phone, undefined, 10.4, false), undefined);
  assert.equal(operaPose(phone, {}, 8.1, false), undefined);
  assert.equal(operaPose(phone, {}, 15.8, false), undefined);
  for (const t of [10.4, 11.8]) {
    const open = show({}, t);
    assert.equal(open.voice > 0.8, true);
    assert.equal(open.voice > show({}, t - 0.63).voice, true);
    assert.equal(open.cue?.open, true);
  }
  const flub = show({ first: { at: 10, hit: false } }, 10.13);
  assert.equal(flub.wince > 0.7, true);
  assert.equal(flub.cue, undefined);
  assert.equal(show({}, 10.07).cue?.open, false);
  assert.equal(show({}, 10.78).cue, undefined);
  assert.equal(show({}, 11.8, true).angle, 0);
  assert.equal(show({}, 11.8, true).voice > 0.8, true);
});

void test('loose plates chatter independently and then yield to the physical teeth, including on reverse seeks', () => {
  const singer = show({ first }, 10.7);
  assert.equal(platePose(phone, singer, 1), undefined);
  const firstPlate = platePose(phone, singer, 0);
  if (!firstPlate) assert.fail('Missing upper teeth');
  assert.equal(
    firstPlate.width > singer.size * 0.2 &&
      firstPlate.x > singer.x + singer.size * 0.22,
    true,
  );
  const hover = show({ first, second }, 12.86);
  const top = platePose(phone, hover, 0);
  const bottom = platePose(phone, hover, 1);
  if (!top || !bottom) assert.fail('Incomplete set');
  assert.equal(bottom.y > top.y, true);
  assert.equal(Math.abs(top.x - bottom.x) < 2, true);
  assert.equal(platePose(phone, show(won, 12.9), 0), undefined);
  assert.equal(show(won, 13.11).gargle > 0.5, true);
  assert.equal(platePose(phone, show({ first, second }, 13.9), 1), undefined);
  assert.deepEqual(platePose(phone, show({ first, second }, 12.86), 0), top);
});
