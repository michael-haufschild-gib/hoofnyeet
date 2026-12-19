import assert from 'node:assert/strict';
import test from 'node:test';
import { Graphics, Sprite } from 'pixi.js';
import {
  boardingOrder,
  GATE,
  passGate,
  untilGate,
} from '../lib/game/catalogue/crew';
import { INK } from '../lib/game/crew/ink';
import { formation, wingPose, type ArcadeShot } from '../lib/game/crew/staging';
import {
  act,
  createGame,
  STEP,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { paradeRig } from './support/parade';

const tiny = {
  w: 568,
  h: 255,
  top: 80,
  bottom: 247,
  x: 257,
  y: 161,
  zoom: 0.43,
  subjectZoom: 0.68,
  live: true,
};
const phone = {
  w: 320,
  h: 471,
  top: 127,
  bottom: 463,
  x: 140,
  y: 264,
  zoom: 0.51,
  subjectZoom: 0.75,
  live: true,
};

function flying() {
  const s = createGame();
  s.phase = 'flight';
  s.reactive = s.launched = true;
  s.contentVersion = 10;
  s.y = -240;
  s.vx = 380;
  s.crew = boardingOrder('farm', 31);
  return s;
}

void test('the last lit passenger takes the trick even if the next step crosses the grace line', () => {
  const s = flying();
  s.phaseTime = Math.floor((GATE.first + GATE.grace) / STEP) * STEP;
  const late = structuredClone(s);
  const old = structuredClone(s);
  old.contentVersion = 9;
  act(s, 'secondary');
  act(old, 'secondary');
  assert.equal(s.crew?.starred, 0);
  for (const play of [s, late, old]) stepGame(play);
  assert.equal(s.crew?.last?.perfect, true);
  assert.equal(s.crew?.team.length, 1);
  assert.equal(s.crew?.gate, 1);
  assert.equal(old.crew?.last?.points, 0);
  assert.equal(late.crew?.last?.points, 0);
  act(late, 'secondary');
  stepGame(late);
  assert.equal(late.crew?.team.length, 0);
  assert.equal(late.crew?.reserved, 1);
});

void test('a turn before the bubble appears visibly reserves the guest without moving the tap centre or claiming a star', (t) => {
  const { parade, close } = paradeRig(['eggatha'], 256);
  t.after(close);
  const open = flying();
  const booked = flying();
  act(booked, 'secondary');
  for (const s of [open, booked]) while (s.phaseTime < 0.94) stepGame(s);
  assert.equal(booked.crew?.reserved, 0);
  assert.equal(booked.crew?.starred, undefined);
  const bonus = structuredClone(booked);
  act(bonus, 'secondary');
  assert.equal(bonus.crew?.starred, 0);
  const pose = (shot: ArcadeShot, s: GameState, quiet = false) => {
    parade.draw(shot, s, quiet, 1);
    const { bubble, dial, cue } = parade;
    assert.equal(parade.action, 'secondary');
    assert.equal(dial.visible || cue.visible, false);
    const guest = bubble.children.find((p) => p instanceof Sprite);
    if (!(guest instanceof Sprite)) assert.fail('Missing guest sprite');
    const strokes = bubble.children.filter((p) => p instanceof Graphics);
    const bounds = bubble.getBounds();
    assert.ok(Math.abs(bounds.left + bounds.right - 2 * bubble.x) < 2);
    assert.ok(Math.abs(bounds.top + bounds.bottom - 2 * bubble.y) < 2);
    return {
      actors: bubble.children.map((p) => p.uid),
      target: [bubble.x, bubble.y, bubble.scale.x, bubble.scale.y],
      palette: strokes.map((p) => p.tint),
      lines: strokes.reduce((n, p) => n + p.context.instructions.length, 0),
      pose: [guest.rotation, guest.width, guest.height],
    };
  };
  for (const shot of [tiny, phone]) {
    for (const quiet of [false, true]) {
      const free = pose(shot, open, quiet);
      const saved = pose(shot, booked, quiet);
      assert.ok(free.palette.includes(INK.lime));
      assert.notDeepEqual(
        saved.palette,
        free.palette,
        'early reservation still looks open',
      );
      assert.ok(saved.lines > free.lines, 'no shape cue for a reserved seat');
      assert.ok(!saved.palette.includes(INK.lemon));
      if (!quiet) assert.notDeepEqual(saved.pose, free.pose);
      const star = pose(shot, bonus, quiet);
      assert.ok(star.palette.includes(INK.lemon));
      assert.notDeepEqual(star.palette, saved.palette);
      for (const state of [saved, star]) {
        assert.deepEqual(state.target, free.target);
        assert.deepEqual(state.actors, free.actors);
      }
      parade.reset();
      assert.deepEqual(pose(shot, booked, quiet), saved);
      assert.deepEqual(pose(shot, open, quiet), free);
    }
  }
});

function flightWith(count: number, progress = 0, honk = false, seed = 31) {
  const s = flying();
  let crew = boardingOrder('farm', seed);
  for (let i = 0; i < count; i++) {
    const at = untilGate(i, 0);
    if (honk && i === count - 1) crew = { ...crew, honkAt: at - 0.01 };
    crew = passGate(crew, at, true, progress);
  }
  s.crew = crew;
  return s;
}

function rider(
  shot: ArcadeShot,
  s: GameState,
  index: number,
  time: number,
  quiet = false,
) {
  const ticket = s.crew?.team[index];
  if (!ticket) assert.fail('Missing seat');
  const frame = { ...s, phaseTime: time };
  return wingPose(
    shot,
    index,
    ticket.at,
    time,
    quiet,
    formation(shot, quiet, frame),
  );
}

void test('the first passenger flies from the rump and compresses into the seat across successive 15 Hz frames', () => {
  const s = flightWith(1);
  const receipt = structuredClone(s.crew);
  for (const shot of [tiny, phone]) {
    const at = (age: number, quiet = false) =>
      rider(shot, s, 0, GATE.first + age, quiet);
    const start = at(0.015),
      air = at(0.13),
      squish = at(0.26),
      seated = at(0.7);
    assert.ok(
      start.x > seated.x + 0.5 * seated.size,
      'guest only fades into its destination',
    );
    assert.ok(start.x < shot.x && air.x < start.x);
    assert.ok(air.height > 1.08 * air.width, 'missing airborne stretch');
    assert.ok(squish.width > 1.12 * squish.height, 'missing landing squash');
    for (const p of [start, air, squish, seated]) {
      assert.ok(
        p.y - p.height * 0.4 >= shot.top && p.y + p.height * 0.4 <= shot.bottom,
      );
      assert.ok(p.x - p.width * 0.4 > 0 && p.x + p.width * 0.4 < shot.x);
    }
    assert.deepEqual(at(0.01, true), at(0.69, true));
    assert.deepEqual(at(0.13), air);
  }
  assert.deepEqual(s.crew, receipt);
});

void test('ordinary catches pass a delayed dip through occupied seats while misses leave the old riders alone', () => {
  const s = flightWith(3);
  const crew = s.crew;
  if (!crew?.last) assert.fail('Missing crossing');
  const at = crew.last.at;
  const miss = { ...s, crew: { ...crew, last: { ...crew.last, points: 0 } } };
  const quiet = { ...s, crew: { ...crew, last: undefined } };
  const delta = (index: number, age: number) => {
    const plain = rider(tiny, quiet, index, at + age);
    assert.deepEqual(rider(tiny, miss, index, at + age), plain);
    const response = rider(tiny, s, index, at + age);
    return {
      down: response.y - plain.y,
      pressure: response.width / plain.width - 1,
    };
  };
  const first = delta(0, 0.13),
    next = delta(1, 0.13);
  assert.ok(
    first.down > 2 && first.pressure > 0.035,
    'no linked reaction on a plain catch',
  );
  assert.ok(first.pressure > next.pressure);
  assert.ok(delta(1, 0.24).pressure > delta(0, 0.24).pressure);
  assert.deepEqual(delta(0, 0.8), { down: 0, pressure: 0 });
});

void test('third and sixth arrivals clear neighbouring riders after a single fast 15 Hz frame', () => {
  for (const [count, honk] of [
    [3, false],
    [6, false],
    [6, true],
  ] as const) {
    const s = flightWith(count, 0.5, honk);
    const last = s.crew?.last;
    if (!last?.stampede) assert.fail('Expected a stampede');
    s.flipActive = true;
    s.flipProgress = 0.67;
    s.flapPose = honk ? 0 : 0.18;
    for (const shot of [phone, tiny]) {
      for (const frame of [1, 2, 3]) {
        const time = last.at + (frame * 1.93) / 15;
        const guest = rider(shot, s, count - 1, time);
        const tag =
          shot.w +
          'px ' +
          count +
          (honk ? ' honking' : '') +
          ' riders, frame ' +
          frame;
        assert.ok(
          guest.x + guest.width * 0.4 < shot.x - 76 * shot.subjectZoom,
          tag + ' obscured Buttercup',
        );
        assert.ok(
          guest.y - guest.height * 0.4 >= shot.top &&
            guest.y + guest.height * 0.4 <= shot.bottom,
          tag + ' clipped',
        );
        for (let index = 0; index < count - 1; index++) {
          const seat = rider(shot, s, index, time);
          const gap = Math.hypot(guest.x - seat.x, guest.y - seat.y);
          assert.ok(
            gap > guest.size * 0.7,
            tag + ' covered passenger ' + index,
          );
        }
      }
    }
  }
});

void test('the hen and her heavier boss turn opposite ways and land with different give', () => {
  const hen = flightWith(1);
  const boss = flying();
  boss.crew = passGate(boardingOrder('office', 31), GATE.first, true, 0);
  const leap = GATE.first + 0.13;
  const land = GATE.first + 0.26;
  const henJump = rider(phone, hen, 0, leap);
  const bossJump = rider(phone, boss, 0, leap);
  assert.ok(henJump.angle * bossJump.angle < 0);
  const henSeat = rider(phone, hen, 0, land);
  const bossSeat = rider(phone, boss, 0, land);
  assert.ok(
    henSeat.width / henSeat.height > bossSeat.width / bossSeat.height + 0.1,
  );
});

void test('an encore rocks the queue without pulling its guest back to the rump', () => {
  const s = flightWith(7);
  const crew = s.crew;
  if (!crew?.last) assert.fail('Missing encore');
  assert.equal(crew.last.friend, crew.team[0]?.friend);
  assert.equal(crew.team.length, 6);
  const at = crew.last.at;
  const pass = { ...s, crew: { ...crew, last: undefined } };
  for (const shot of [tiny, phone]) {
    const mark = at + 0.015;
    assert.deepEqual(rider(shot, s, 0, mark), rider(shot, pass, 0, mark));
    const echo = at + 0.13;
    assert.ok(rider(shot, s, 0, echo).width > rider(shot, pass, 0, echo).width);
    assert.deepEqual(
      rider(shot, s, 0, echo, true),
      rider(shot, pass, 0, mark, true),
    );
  }
});

// Quick Farm, seed 42. Hold RUN, jump through centre, turn at flight ticks
// 41, 223, 413 and 595 if still aloft. Centres and sizes include foreground zoom.
void test('seated guests clear the parasol and the trailing fish during JAB', () => {
  const tall = { w: 390, h: 727, top: 130, bottom: 719 };
  const short = { w: 667, h: 310, top: 80, bottom: 302 };
  const wide = { w: 1204, h: 534, top: 148, bottom: 526 };
  const covered: string[] = [];
  for (const [screen, camera, roll, prop] of [
    // JAB at tick 287 puts the fish directly behind the parasol.
    [phone, [148, 223, 0.731], [287, 0.627, 1, 0], [48, 219, 62]],
    [phone, [148, 223, 0.731], [287, 0.627, 1, 0], [51, 212, 71]],
    [tiny, [252, 135, 0.492], [464, 0.5, 2, 0], [167, 121, 56]],
    // Quack after the third JAB catch, then Porkchop after four EJECTs.
    [phone, [149, 306, 0.73], [554, 0, 3, 1], [65, 320, 64]],
    [phone, [149, 312, 0.721], [737, 0, 4, 2], [58, 322, 64]],
    // Stock Spring, with the parasol riding directly in the wake.
    [tall, [181, 470, 0.89], [451, 0.373, 2, 0], [46, 444, 74]],
    [short, [290, 205, 0.877], [595, 0, 3, 0], [178, 181, 78]],
    [wide, [535, 279, 1.236], [438, 0.245, 2, 0], [335, 262, 104]],
  ] as const) {
    const [x, y, zoom] = camera;
    const [tick, turn, count, index] = roll;
    const [fx, fy, span] = prop;
    const s = flightWith(count, 0.5, false, 42);
    s.flipActive = turn > 0;
    s.flipProgress = turn;
    const shot = { ...screen, x, y, zoom, subjectZoom: zoom };
    const guest = rider(shot, s, index, tick * STEP);
    const distance = Math.hypot(guest.x - fx, guest.y - fy);
    if (distance < (span + guest.size) * 0.4)
      covered.push(screen.w + 'px at ' + tick + ' behind ' + span + 'px prop');
  }
  assert.deepEqual(covered, []);
});
