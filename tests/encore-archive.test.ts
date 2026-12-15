import assert from 'node:assert/strict';
import test from 'node:test';
import { stageSpace } from '../lib/game/art/optics';
import { crashLineup, type Pinball } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { shortCut } from '../lib/game/catalogue/encores/pace';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { operaPose } from '../lib/game/effects/opera/blocking';
import { tablePose, ballPose } from '../lib/game/effects/pinball/blocking';
import { operatingPose } from '../lib/game/effects/surgery/blocking';

const phone = {
  w: 375,
  h: 710,
  top: 135,
  bottom: 610,
  x: 244,
  y: 438,
  zoom: 0.33,
};

// These are recorded times in seconds. Deriving them from the current rail
// would let a change to the live score silently move the archived performers.
const reels = [
  {
    count: 6,
    notes: [5.1, 6.26],
    stitches: [3.94, 7.42],
    balls: [5.1, 6.26, 7.42],
  },
  {
    count: 10,
    notes: [10.3, 11.6],
    stitches: [9, 12.9],
    balls: [10.3, 11.6, 12.9],
  },
  {
    count: 7,
    notes: [10.4, 11.8],
    stitches: [7.65, 12.9],
    balls: [8.73, 10.48, 12.23],
  },
] as const;

function recording(count: number, turn: number, time: number): CrashFrame {
  const show = crashLineup(boardingOrder('farm', 523), {
    opening: 'bubbles',
    apex: 'shoal',
    finale: 'surgery',
  });
  if (count !== 7)
    show.bank = {
      turn,
      state: 'live',
      pot: 0,
      ...(count === 10 ? { encore: true as const } : {}),
    };
  return {
    time,
    show,
    bodies: [],
    kicks: 0,
    abilityReady: false,
    abilityAge: time,
    focusX: 4240,
    focusY: -120,
    havoc: 850,
    bossHits: 0,
    caption: '',
    flash: 0,
    synergy: '',
  };
}

void test('the singer opens her mouth on both recorded notes at each playback speed', () => {
  for (const { count, notes } of reels) {
    for (const time of notes) {
      const w = recording(count, count - 3, time);
      for (const still of [false, true]) {
        const singer = operaPose(
          phone,
          {},
          time,
          still,
          !!w.show?.bank,
          shortCut(w.show),
        );
        assert.ok(singer && singer.voice > 0.8, count + ' beats at ' + time);
        assert.equal(!!singer.cue?.open, count === 7);
      }
    }
  }
});

void test('the surgeon is visible and ready for both the first stitch and the final yank', () => {
  for (const { count, stitches } of reels) {
    for (const [index, time] of stitches.entries()) {
      const w = recording(count, count - (index ? 1 : 4), time);
      const s = w.show?.surgery;
      if (!s) assert.fail('missing show');
      if (index) s.links = [{ at: stitches[0], bodyId: 6 }];
      const p = operatingPose(phone, w, false);
      assert.ok(p && p.open > 0.98 && p.glow, count + ' beats at ' + time);
      assert.ok(stageSpace(w) > 0.85);
      assert.equal(operatingPose(phone, w, true)?.motion, 0);
    }
  }
  assert.equal(operatingPose(phone, recording(10, 2, 3.94), false), undefined);
});

void test('the table keeps all three feeds, including the old automatic six-ring cabinet', () => {
  for (const { count, balls } of reels) {
    const table: Pinball = { shots: [] };
    if (count !== 7) table.auto = true;
    if (count === 10) table.encore = true;
    for (const [turn, time] of balls.entries()) {
      const pose = tablePose(phone, table, time, false);
      if (!pose) assert.fail('missing table at ' + time);
      assert.equal(pose.serve?.turn, turn);
      assert.equal(!!pose.aiming, count === 7);
      assert.equal(pose.enter, 1);
    }
  }
});

void test('a six-ring shot reappears at its exact position after seeking back through the pot', () => {
  const shot = {
    turn: 0,
    at: 5.1,
    serve: 4.82,
    banks: 2,
    chain: 1,
    points: 150,
    potted: 5.56,
  };
  const table: Pinball = { auto: true, shots: [shot] };
  const sample = (time: number) => {
    const pose = tablePose(phone, table, time, false);
    if (!pose) assert.fail('lost archived shot');
    assert.equal(pose.shot, shot);
    return ballPose(pose);
  };
  const airborne = sample(5.18);
  assert.ok(airborne && Number.isFinite(airborne.y));
  assert.equal(sample(5.69), undefined);
  assert.deepEqual(sample(5.18), airborne);
});
