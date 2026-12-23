import assert from 'node:assert/strict';
import test from 'node:test';
import { replayFrame } from '../lib/game/replay';
import { routineScore } from '../lib/game/routine';
import {
  PHYSICS,
  STEP,
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  type GameState,
  type GameEvent,
} from '../lib/game/simulation';

// The trampoline's splash borrows this recording with its own pitch.
// Only a fish imparting an impulse gets an unmodified water cue.
function surf(e: GameEvent) {
  return e.sound === 'water' && !e.foley;
}

function opening(seed: number, reserve = 3, reactive = true) {
  const s = createGame();
  startGame(s);
  s.bill = { opening: 'inspector', apex: 'shoal', finale: 'carriage' };
  s.reactive = reactive;
  s.seed = seed;
  s.flaps = s.maxFlaps = reserve;
  let trot = 0;
  for (let i = 0; i < 1800; i++) {
    if (s.phase === 'runup') {
      if (trot++ % 24 === 0) act(s, 'primary');
      const signal = jumpTarget(s);
      if (s.x >= signal.center) act(s, 'secondary');
    }
    stepGame(s);
    if (s.phase === 'flight') return s;
  }
  assert.fail('Run-up missed the bed');
}

function cross(seed: number, press: number, reserve = 3, reactive = true) {
  const s = opening(seed, reserve, reactive);
  const actions: [number, 'primary' | 'secondary'][] = [
    [0.825, 'secondary'],
    [2.375, 'secondary'],
    [3.925, 'secondary'],
    [press, 'primary'],
  ];
  if (reserve > 1) actions.push([1.07, 'primary']);
  actions.sort((a, b) => a[0] - b[0]);
  const samples: GameState[] = [];
  for (let i = 0; i < 3000 && s.phase === 'flight'; i++) {
    const input = actions[0];
    if (input && s.phaseTime + STEP / 2 >= input[0]) {
      act(s, input[1]);
      actions.shift();
    }
    samples.push({ ...s, rings: s.rings.slice(), events: [] });
    stepGame(s);
  }
  assert.equal(s.phase, 'landing');
  return { s, samples };
}

void test('the same roll can surf the early duck, circling seal or late pig only by moving the flap', () => {
  const slots = [
    [2, 1.89],
    [1, 2.47],
    [6, 3.02],
  ] as const;
  for (const [seed, aim] of slots) {
    for (const [, press] of slots) {
      const { s } = cross(seed, press);
      const ride = s.crew?.fish?.ride;
      assert.equal(!!ride, press === aim, seed + ' @ ' + press);
      assert.equal(s.events.filter(surf).length, Number(press === aim));
      assert.equal(s.flaps, 1);
      assert.equal(s.crew?.team[2]?.stampede, true);
      assert.equal(s.crew?.team[2]?.perfect, true);
      if (!s.routine) assert.fail('Missing judges');
      assert.equal(s.style, routineScore(s.routine));
    }
  }
});

void test('a scoop moves the actual pony through the third ring and pays the shove only on contact', () => {
  const { s, samples } = cross(1, 2.47);
  const fish = s.crew?.fish;
  if (!fish?.ride || !fish.dive) assert.fail('No surf receipt');
  const index = samples.findIndex((frame) => frame.crew?.fish?.ride);
  const before = samples[index - 1],
    hit = samples[index];
  if (!before || !hit) assert.fail('Missing contact frames');
  assert.equal(before.crew?.fish?.ride, undefined);
  assert.ok(hit.y > -240 && hit.y < -170);
  assert.ok(fish.ride.push > 90);
  assert.ok(
    Math.abs(hit.vx - before.vx * Math.exp(-0.018 * STEP) - fish.ride.push) <
      0.01,
  );
  assert.equal(hit.phaseTime, fish.ride.at);
  assert.deepEqual(s.rings, [0, 1, 2]);
  assert.equal(s.events.filter((e) => e.kind === 'glide').length, 1);
  assert.equal(s.routine?.ringPoints, 225);
  assert.equal(s.crew?.team.length, 3);
  assert.equal(samples[0]?.crew?.fish, undefined);
  const course = cross(1, 2.47, 3, false).s;
  assert.deepEqual(course.rings, [0, 1]);
  assert.ok(s.flightDistance > course.flightDistance + 30);
});

void test('hitting a fish freezes with the scene clock and cannot leak into an earlier replay pose', () => {
  const { samples, s } = cross(6, 3.02);
  const index = samples.findIndex((frame) => frame.crew?.fish?.ride);
  const hit = samples[index],
    before = samples[index - 1];
  if (!before || !hit) assert.fail('Missing contact');
  const restored = replayFrame(samples, hit.time - STEP / 2);
  assert.equal(restored.crew?.fish?.ride, undefined);
  assert.ok(restored.vx <= before.vx);
  assert.equal(
    replayFrame(samples, hit.time).crew?.fish?.ride?.at,
    hit.phaseTime,
  );
  const pending = { ...before, paused: true, events: [] };
  stepGame(pending);
  assert.equal(pending.phaseTime, before.phaseTime);
  const currentRide = () => pending.crew?.fish?.ride;
  assert.equal(currentRide(), undefined);
  pending.paused = false;
  stepGame(pending);
  assert.equal(pending.vx, hit.vx);
  assert.equal(currentRide()?.at, hit.phaseTime);
  startGame(s);
  assert.equal(s.crew, undefined);
  assert.equal(currentRide()?.at, hit.phaseTime);
});

void test('one reserved flap can surf once without turning honks into lift or an extra wing', () => {
  const { s } = cross(1, 2.47, 1);
  assert.equal(s.flaps, 0);
  assert.equal(s.events.filter((e) => e.kind === 'flap').length, 1);
  assert.equal(s.events.filter(surf).length, 1);
  const squandered = cross(1, 0.3, 1);
  assert.equal(squandered.s.crew?.fish, undefined);
  const dry = squandered.samples.find((f) => f.phaseTime > 2.35);
  if (!dry) assert.fail('Short flight');
  const { vx, vy } = dry;
  for (let j = 0; j < 10; j++) act(dry, 'primary');
  assert.equal(dry.vy, vy);
  assert.equal(dry.vx, vx);
  assert.equal(dry.flaps, 0);
});

void test('a late scoop spends its real flap but a passing fish awards nothing', () => {
  const { s, samples } = cross(1, 2.93);
  assert.ok(
    samples.some((p) => p.phaseTime > 3.2 && p.phaseTime < 3.5 && p.y > -250),
  );
  assert.equal(s.flaps, 1);
  assert.equal(s.crew?.fish?.ride, undefined);
  assert.ok(samples.every((p) => p.y >= PHYSICS.jetstreamAltitude));
  assert.equal(s.events.some(surf), false);
});
