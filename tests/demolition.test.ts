import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { CanvasTextMetrics } from 'pixi.js';
import { TABLE } from '../lib/game/catalogue/encores/pinball';
import { createGame, type GameState } from '../lib/game/game-state';
import { Bubble } from '../lib/game/mayhem/bubble';
import {
  drive,
  type Rider,
  type Stop,
  type Venue,
} from '../lib/game/mayhem/route';
import { casualties, strafe, survives } from '../lib/game/mayhem/toll';
import { rooftops, type Flight } from './support/rooftops';

const SEEDS = [1, 719, 4711, 0xfffffff0];

/** A long low flight, sixty times a second. */
function tour(seed: number, y: number, metres = 60_000) {
  const crashes: Venue[] = [];
  let stops: readonly Stop[] = [];
  for (let x = 1200; x < metres; x += 25) {
    const rider: Rider = { seed, x, y, vx: 1500, vy: 0, time: x, gravity: 1 };
    const next = drive(stops, rider);
    const known = stops.map((s) => [s.slot, s.x, s.venue, s.sky]);
    assert.deepEqual(
      next.stops
        .slice(0, known.length)
        .map((s) => [s.slot, s.x, s.venue, s.sky]),
      known,
      'a booking never moves',
    );
    if (next.struck) crashes.push(next.struck.venue);
    stops = next.stops;
  }
  return { stops, crashes };
}

void test('every road brings new attractions, leaves each joke its room and wrecks each of them once', () => {
  const openings = new Set<string>();
  for (const seed of SEEDS) {
    const { stops, crashes } = tour(seed, -120);
    assert.deepEqual(tour(seed, -120).stops, stops);
    assert.ok(stops.length >= 16);
    assert.ok(stops.every((s) => !s.sky));
    for (const [i, stop] of stops.entries())
      assert.ok(i === 0 || stop.x - (stops[i - 1]?.x ?? 0) >= 2600);
    assert.equal(new Set(stops.slice(0, 9).map((s) => s.venue)).size, 9);
    assert.equal(crashes.length, stops.filter((s) => s.hit).length);
    assert.ok(crashes.length >= stops.length - 1);
    openings.add(
      stops
        .slice(0, 3)
        .map((s) => s.venue)
        .join(),
    );
  }
  assert.ok(openings.size >= 3, 'seeds open differently');
});

void test('high up she meets aircraft and passes over the roofs she had been booked into', () => {
  const { stops } = tour(719, -900);
  assert.ok(stops.every((s) => s.sky));
  assert.ok(stops.slice(0, -1).every((s) => s.hit?.y === -900));
  const road = tour(719, -120, 9000).stops.map(({ hit: _, ...stop }) => stop);
  const [first] = road;
  if (!first) assert.fail('No booking');
  const over = { seed: 719, vx: 1500, vy: 0, time: 1, gravity: 1 };
  assert.equal(drive(road, { ...over, x: first.x, y: -900 }).struck, undefined);
  assert.equal(
    drive(road, { ...over, x: first.x, y: -100 }).struck?.slot,
    first.slot,
  );
});

function flight(hz: number, contentVersion = 11) {
  const pauses: number[] = [];
  const tick = (s: Flight) => {
    strafe(s);
    pauses.push(s.hitStop);
  };
  return { ...rooftops(hz, tick, contentVersion), pauses };
}

void test('the same spectators die at the same moment whatever the tick rate, one time each', () => {
  const slow = [...(casualties(flight(60).s.toll)?.values() ?? [])];
  const fast = [...(casualties(flight(240).s.toll)?.values() ?? [])];
  assert.ok(slow.length >= 3);
  assert.deepEqual(
    slow.map((c) => c.cell),
    fast.map((c) => c.cell),
  );
  assert.equal(new Set(slow.map((c) => c.cell)).size, slow.length);
  for (const [i, body] of slow.entries()) {
    assert.ok(Math.abs(body.at - (fast[i]?.at ?? 0)) < 0.02);
    const { toll } = flight(60).s;
    assert.equal(survives(toll, body.cell, body.at - 0.01), true);
    assert.equal(survives(toll, body.cell, body.at), false);
  }
});

void test('a wrecked attraction is felt and heard, and earlier recordings stay bloodless', () => {
  const { s, events, pauses } = flight(120);
  const wrecks = s.toll?.stops.filter((stop) => stop.hit) ?? [];
  assert.ok(wrecks.length >= 2);
  const crashes = events.filter((e) => !e.sound?.startsWith('line-'));
  assert.equal(crashes.length, wrecks.length * 2);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
  assert.equal(pauses.filter((p) => p > 0).length, wrecks.length);
  const old = flight(120, 10);
  assert.equal(old.s.toll, undefined);
  assert.equal(old.events.length, 0);
});

const wide = {
  w: 1280,
  h: 624,
  zoom: 0.8,
  reduced: false,
  world: { x: 320, y: 480 },
};
const phone = {
  ...wide,
  w: 393,
  h: 690,
  zoom: 0.55,
  world: { x: -40, y: 560 },
};

/** Every line of text is two rows of the longest permitted width. */
function typeset(t: TestContext) {
  t.mock.method(CanvasTextMetrics, 'measureText', () => ({
    width: 250,
    height: 52,
    lines: ['', ''],
    lineWidths: [250, 250],
    lineHeight: 26,
    maxLineWidth: 250,
    fontProperties: { ascent: 20, descent: 6, fontSize: 25 },
  }));
}

/** Somebody with a speech in the middle of the picture. */
function speech(
  set?: (s: GameState) => void,
  { lens = wide, x = 600, y = -200 } = {},
) {
  const s = createGame();
  Object.assign(s, { phase: 'flight', x: 400, y: -260 });
  set?.(s);
  const bubble = new Bubble();
  const stop: Stop = { slot: 1, x, venue: 'hospital', sky: false };
  const pose = { x, y, lean: 0.1 };
  bubble.draw(lens, s, {
    stop,
    t: 1.6,
    wide: 500,
    high: 500,
    pose,
  });
  const { zoom, world } = lens;
  const pony = { x: world.x + s.x * zoom, y: world.y + s.y * zoom };
  return { area: bubble.area, pony };
}

void test('a speech balloon stays on the screen and beside Buttercup wherever the speaker lands', (t) => {
  typeset(t);
  for (const lens of [wide, phone])
    for (const x of [80, 300, 520, 740, 960])
      for (const y of [-700, -400, -160]) {
        const { area, pony } = speech(undefined, { lens, x, y });
        const spot = [lens.w, x, y].join();
        if (!area) assert.fail('Nobody speaks at ' + spot);
        // The area includes a margin of eight units around the paper.
        assert.ok(area.left >= -5 && area.right <= lens.w + 5, spot);
        assert.ok(area.top >= 0 && area.bottom <= lens.h, spot);
        const beside = area.right <= pony.x || area.left >= pony.x;
        const clear = area.bottom <= pony.y - 40 || area.top >= pony.y + 40;
        assert.equal(beside || clear, true, spot);
      }
});

void test('nobody talks behind the pinball machine or across the soloist', (t) => {
  typeset(t);
  const crash = (time: number, show: object) => (s: GameState) => {
    s.phase = 'landing';
    s.wreck = Object.assign(Object.create(null), {
      time,
      focusX: 400,
      focusY: -260,
      show,
    });
  };
  const table = { pinball: { shots: [] } };
  const before = speech(crash(TABLE.enter - 0.5, table)).area;
  assert.ok((before?.right ?? 0) - (before?.left ?? 0) > 280);
  assert.equal(speech(crash(TABLE.enter + 0.1, table)).area, undefined);
  assert.equal(speech(crash(TABLE.end - 0.1, table)).area, undefined);
  const sung = (s: GameState) => {
    crash(3.2, { curtain: 2.6 })(s);
    s.bill = {
      opening: 'solar',
      apex: 'rally',
      finale: 'opera',
      soloist: 'cow',
    };
  };
  assert.equal(speech(sung).area, undefined);
});
