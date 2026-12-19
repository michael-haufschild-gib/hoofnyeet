import assert from 'node:assert/strict';
import test from 'node:test';
import type { Playbill } from '../lib/game/acts/casting';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import { STOMP_READY, type CrashShow } from '../lib/game/catalogue/crash-show';
import {
  checkDeadline,
  RINGS,
  ringAt,
  wager,
  type Bank,
} from '../lib/game/catalogue/encores/banking';
import { invasionAt, snackAt } from '../lib/game/effects/invasion/supper';
import { orbitBox } from '../lib/game/effects/invasion/blocking';

const bill: Playbill = { opening: 'saucer', apex: 'rally', finale: 'invasion' };
const uninvited: Playbill = { ...bill, finale: 'carriage' };

function arrival(): Bank {
  return { turn: RINGS.interval, state: 'live', pot: 0, encore: true };
}
function lineup(bank?: Bank): CrashShow {
  return { bank, waiting: [], calls: 0, volunteers: 0, bounces: 0, perfect: 0 };
}
function pose(bank: Bank, time: number, reduced = false) {
  const p = invasionAt(bill, { show: lineup(bank), time }, reduced);
  if (!p) assert.fail('Missing supper at ' + time);
  return p;
}
const last = ringAt(RINGS.count - 1);

void test('only the booked ten-bounce show enters, and it leaves the stage to the boot', () => {
  const legacy = arrival();
  delete legacy.encore;
  const frame = { show: lineup(arrival()), time: 8.53 };
  assert.equal(invasionAt(uninvited, frame, false), undefined);
  assert.equal(invasionAt(undefined, frame, false), undefined);
  assert.equal(invasionAt(bill, null, false), undefined);
  for (const show of [undefined, lineup(), lineup(legacy)]) {
    assert.equal(invasionAt(bill, { ...frame, show }, false), undefined);
  }
  const booked = invasionAt(bill, frame, false);
  assert.equal(booked?.eaten, 0);
  const stomp = {
    at: frame.time,
    x: 2,
    y: 3,
    bodyId: 4,
    charge: { timing: 0, apex: false, energy: 0, points: 0 },
  };
  assert.equal(
    invasionAt(bill, { ...frame, show: { ...frame.show, stomp } }, false),
    undefined,
  );
  for (const time of [7.999, STOMP_READY - 0.001, STOMP_READY, 14]) {
    assert.equal(invasionAt(bill, { ...frame, time }, false), undefined);
  }
});

void test('archived four-beat films keep the distinct gold, green and missed recoils', () => {
  let bank = arrival();
  for (let i = 0; i < 4; i++) {
    const at = ringAt(i + RINGS.interval);
    const gold = wager(bank, at, 'primary', lineup(bank));
    const green = wager(bank, at - 0.25, 'primary', lineup(bank));
    const early = wager(bank, at - 0.4, 'primary', lineup(bank));
    const behind = checkDeadline(bank, at + 0.281);
    const p = pose(gold, at + 0.074);
    const normal = pose(green, at - 0.25 + 0.074);
    const miss = pose(early, at - 0.4 + 0.074);
    const late = pose(behind, at + 0.31);
    assert.ok(p.kick > normal.kick && normal.kick > 0.25, 'grade on turn ' + i);
    assert.ok(miss.kick < -0.25 && late.kick < -0.25, 'miss on turn ' + i);
    assert.equal(p.eaten, Math.min(3, i + 1));
    if (i < 3) {
      const before = snackAt(pose(bank, at - 0.04), i);
      const after = snackAt(pose(gold, at + 0.315), i);
      assert.ok(before.size > 0.25 && after.size === 0, 'one snack at a time');
    } else {
      assert.ok(p.shorts > 0.97 && p.release > 0.99);
      assert.notEqual(p.squash, miss.squash);
    }
    bank = gold;
  }
});

void test('without input three courses vanish and the pilot returns without his trousers before the last star', () => {
  let bank = arrival();
  for (let i = 0; i < 3; i++) {
    const at = ringAt(i + RINGS.interval);
    const waiting = pose(bank, at + 0.17);
    const guest = snackAt(waiting, i);
    assert.ok(waiting.open > 0.65 && guest.size > 0.24);
    bank = checkDeadline(bank, at + 0.282);
  }
  const surprise = pose(bank, last - 0.21);
  assert.equal(surprise.eaten, 3);
  assert.ok(surprise.shorts > 0.96);
  for (let i = 0; i < 3; i++) {
    const guest = snackAt(surprise, i);
    assert.ok(guest.size > 0.14 && Math.hypot(guest.x, guest.y) > 0.32);
  }
  const spill = pose(checkDeadline(bank, last + 0.29), last + 0.32);
  assert.ok(spill.kick < 0 && spill.shorts > 0.9);
});

void test('a rewind, a second finger on BOOST and an earlier world cannot perturb a recorded mouthful', () => {
  const at = ringAt(RINGS.interval);
  const bank = Object.freeze(wager(arrival(), at, 'primary', lineup()));
  const first = pose(bank, at + 0.19);
  const fuel = wager(bank, at + 0.17, 'secondary', lineup(bank));
  assert.ok(fuel.boosts?.length);
  assert.deepEqual(pose(fuel, at + 0.19), first);
  pose(arrival(), 8.1, true);
  pose(checkDeadline(bank, at + 1.78), at + 1.8);
  assert.deepEqual(pose(bank, at + 0.19), first);
  assert.equal(bank.turn, RINGS.interval + 1);
});

void test('reduced motion chooses a different still for each verdict and holds it as the clock runs', () => {
  let bank = arrival();
  const frames = [];
  for (let i = 0; i < 4; i++) {
    const at = ringAt(i + RINGS.interval);
    const start = pose(bank, at - 0.52, true);
    const end = pose(bank, at + 0.03, true);
    assert.deepEqual(start, end);
    assert.deepEqual(snackAt(start, i % 3), snackAt(end, i % 3));
    frames.push(start.eaten);
    bank = wager(bank, at + 0.05, 'primary', lineup(bank));
  }
  assert.deepEqual(frames, [0, 1, 2, 3]);
  const won = pose(bank, last + 0.16, true);
  assert.equal(won.shorts, 1);
  assert.equal(won.motion, 0);
});

const phone: ArcadeShot = {
  w: 390,
  h: 716,
  top: 73,
  bottom: 636,
  x: 206,
  y: 466,
  zoom: 0.58,
};
const desktop: ArcadeShot = {
  w: 1248,
  h: 742,
  top: 82,
  bottom: 712,
  x: 730,
  y: 492,
  zoom: 0.94,
};

void test('the orbit stays on stage outside the hero and the recorded boss broadcast', () => {
  const tv = { left: 0, top: 83, right: 161, bottom: 207 };
  for (const shot of [phone, desktop]) {
    const seat = orbitBox(shot, tv);
    assert.ok(seat && seat.size > 96, 'still legible with the TV');
    assert.ok(
      seat.x - 0.72 * seat.size >= 0 && seat.x + 0.72 * seat.size <= shot.w,
    );
    assert.ok(
      seat.y - 0.65 * seat.size >= shot.top &&
        seat.y + 0.65 * seat.size <= shot.bottom,
    );
    assert.ok(
      seat.x - 0.71 * seat.size >= tv.right ||
        seat.y - 0.63 * seat.size >= tv.bottom,
    );
    assert.ok(
      Math.hypot(seat.x - shot.x, seat.y - shot.y) > 0.61 * seat.size + 56,
    );
  }
  assert.equal(orbitBox({ ...phone, bottom: 78 }), undefined);
});

void test('an early finger starts the jaw at its current width, even at the very first possible input frame', () => {
  const bank = arrival();
  const at = ringAt(RINGS.interval) - RINGS.approach;
  const caught = wager(bank, at, 'primary', lineup(bank));
  assert.equal(caught.last?.grade, 'early');
  const start = pose(bank, at);
  const hit = pose(caught, at);
  assert.equal(hit.open, start.open);
  assert.deepEqual(snackAt(hit, 0), snackAt(start, 0));
  assert.ok(pose(caught, at + 0.08).open > hit.open + 0.36);
});

void test('short landscape seats the planet between the TV and the player prompt', () => {
  const tv = { left: 0, right: 180, top: 55, bottom: 191 };
  const wager = { left: 342, right: 510, top: 55, bottom: 121 };
  const shot = {
    w: 568,
    h: 255,
    top: 55,
    bottom: 221,
    live: true,
    x: 426,
    y: 164,
    zoom: 0.28,
    wager,
  };
  const slot = orbitBox(shot, tv);
  assert.ok(slot && slot.size > 72, 'even the smallest screen has a free seat');
  assert.ok(slot.x - slot.size * 0.7 > tv.right);
  assert.ok(slot.x + slot.size * 0.7 < wager.left);
  assert.ok(slot.y - slot.size * 0.67 > shot.top);
});

function untimed(turn = 0): Bank {
  return { ...arrival(), untimed: true, turn };
}

void test('the current free-bounce act serves all three courses even when the player never touches the controls', () => {
  const untouched = Object.freeze(untimed());
  for (let i = 0; i < 3; i++) {
    const due = ringAt(RINGS.interval + i);
    const before = pose(untouched, due - 0.16);
    assert.equal(before.eaten, i);
    assert.equal(before.kick, 0, 'no invented hit');
    assert.ok(snackAt(before, i).size > 0.2);
    const after = pose(untouched, due + 0.316);
    assert.equal(after.eaten, i + 1);
    assert.equal(snackAt(after, i).size, 0);
  }
  assert.equal(untouched.turn, 0);
  const end = pose(untouched, 12.76);
  assert.equal(end.shorts, 1);
  assert.equal(end.release, 1);
  assert.equal(pose(untouched, 12.76, true).shorts, 1);
});

void test('early charges pull a course forward and rapid catch-up presses never resurrect a swallowed actor', () => {
  let live = untimed(RINGS.interval);
  for (let i = 0; i < 4; i++) {
    const at = ringAt(live.turn) - RINGS.approach;
    live = wager(live, at, 'primary', lineup(live));
    const p = pose(live, at + 0.077);
    assert.ok(p.kick > 0.9);
    assert.equal(p.eaten, Math.min(3, i + 1));
    if (i < 3) assert.equal(snackAt(pose(live, at + 0.34), i).size, 0);
  }
  let behind = untimed();
  for (const at of [10.67, 11.01, 11.34, 11.68, 12.04, 12.41, 12.81, 13.16]) {
    behind = wager(behind, at, 'primary', lineup(behind));
    const p = pose(behind, at + 0.07);
    assert.ok(p.kick > 0.9, 'sing back at ' + at);
    assert.equal(p.eaten, at < 11.6 ? 2 : 3);
    if (at < 12.05) assert.equal(snackAt(p, 0).size, 0);
  }
  assert.equal(behind.turn, 8);
  assert.equal(pose(behind, 13.21).shorts, 1);
});

void test('portrait keeps a readable planet beside a high, fast rider without cutting into the glass', () => {
  const high = {
    w: 390,
    h: 727,
    top: 138,
    bottom: 686,
    zoom: 0.088,
    x: 216,
    y: 338,
    loupe: 65.52,
    live: true,
  };
  const slot = orbitBox(high);
  assert.ok(slot && slot.size > 105);
  assert.ok(
    Math.hypot(slot.x - high.x, slot.y - high.y) >
      0.77 * slot.size + high.loupe + 14,
  );
});

void test('Buttercup can drive under a whole mouthful without Saturn crossing her lane', () => {
  // A stolen ride takes focus past a bouncing head. Neither command overlay
  // nor the arrival of the magnifier should unseat a visible planet.
  const ride = [
    [417, 240, 0, 374, 497, 122, 249],
    [353, 234, 0, 292, 418, 125, 244],
    [330, 215, 54, 264, 431, 97, 266],
    [309, 204, 54, 237, 356, 112, 251],
    [314, 195, 54, 236, 377, 118, 244],
    [430, 265, 0, 317, 482, 106, 270],
    [665, 268, 0, 601, 724, 129, 248],
  ] as const;
  for (const live of [true, false]) {
    for (const [x, y, loupe, left, right, top, bottom] of ride) {
      const slot = orbitBox({
        w: 915,
        h: 412,
        top: 80,
        bottom: 404,
        x,
        y,
        zoom: 0.552,
        loupe,
        live,
        face: { left, right, top, bottom },
      });
      assert.ok(slot && slot.size > 128);
      assert.ok(slot.x < 184, `Saturn flew to ${slot.x} at driver x=${x}`);
      assert.ok(slot.x + 0.79 * slot.size <= left);
    }
  }
});
