import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneRate } from '../lib/game/data/motion-clock';
import {
  act,
  createClock,
  createGame,
  jumpTarget,
  startGame,
  STEP,
} from '../lib/game/simulation';

void test('a slow phone never loses accelerated ticks to the background-tab clamp', () => {
  for (const hz of [10, 15, 24, 30, 60, 90, 144]) {
    const s = createGame();
    const clock = createClock();
    let wall = 0;
    let n = 0;
    const tick = (span: number) => {
      wall += span;
      n++;
    };
    for (let i = 0; i < hz; i++) clock.advance(s, 1 / hz, tick, () => 2);
    assert.equal(n, 240, hz + ' Hz');
    assert.ok(Math.abs(wall - 1) < 1e-9);
    s.paused = true;
    clock.advance(s, 8, tick, () => 2);
    assert.equal(n, 240);
    s.paused = false;
    clock.advance(s, 0.5, tick, () => 2);
    assert.equal(n, 264);
    s.hitStop = 12 * STEP;
    clock.advance(s, 0.1, tick, () => 2);
    assert.equal(n, 276);
    assert.ok(Math.abs(s.time - 2.2) < 1e-9);
  }
});

function sprint(hz: number) {
  const s = createGame();
  startGame(s);
  s.reactive = true;
  const clock = createClock();
  let wall = 0;
  let ticks = 0;
  const events: [string, number][] = [];
  const sample = (seconds: number) => {
    wall += seconds;
    ticks++;
    if (s.phase === 'runup') {
      if (jumpTarget(s).ready) act(s, 'secondary');
      else if (ticks % 18 === 0) act(s, 'primary');
    }
    if (s.phase === 'flight' && ticks % 50 === 0)
      act(s, ticks % 100 === 0 ? 'primary' : 'secondary');
    for (const e of s.events) events.push([e.kind, wall]);
    s.events = [];
  };
  for (let i = 0; i < 12 * hz; i++) clock.advance(s, 1 / hz, sample, sceneRate);
  assert.equal(s.phase, 'landing');
  const launch = events.find(([kind]) => kind === 'bounce');
  const strike = events.find(([kind]) => kind === 'land');
  assert.ok(launch && launch[1] < 5, 'time to spring ' + launch?.[1]);
  assert.ok(
    strike && strike[1] - launch[1] < 6,
    'time to landing ' + strike?.[1],
  );
  return { events, ticks, distance: s.distance, flips: s.flips, wall };
}

void test('changing the display rate never changes the launch, catches or touchdown', () => {
  const reference = sprint(120);
  for (const hz of [15, 24, 30, 60, 144])
    assert.deepEqual(sprint(hz), reference);
});

void test('the archived v10 descent and rollout still use the original speed ramp', () => {
  const s = createGame();
  s.contentVersion = 10;
  s.reactive = true;
  s.phase = 'flight';
  s.phaseTime = 3;
  s.y = -320;
  const high = sceneRate(s);
  s.vy = 200;
  s.y = -24;
  const impact = sceneRate(s);
  assert.ok(high > 1.4 && impact < 1.3);
  s.phase = 'landing';
  s.phaseTime = 0;
  assert.ok(sceneRate(s) < 1.1);
  s.phaseTime = 4;
  const run = sceneRate(s);
  assert.equal(run, 1.48, 'sustain the sprint through the whole wreck');
  s.phaseTime = 12.5;
  assert.equal(sceneRate(s), run);
  s.contentVersion = 9;
  assert.equal(sceneRate(s), 1);
  s.phase = 'flight';
  assert.equal(sceneRate(s), 0.94);
});

void test('a malformed device delta cannot poison later ticks and an invalid speed cannot stall the loop', () => {
  for (const invalid of [NaN, Infinity, 0, -1, Number.MAX_VALUE]) {
    const clock = createClock(),
      s = createGame();
    clock.advance(s, Number.NaN);
    clock.advance(s, STEP);
    assert.equal(s.time, STEP);
    let first = true;
    const speed = () => {
      if (!first) return 1;
      first = false;
      return invalid;
    };
    clock.advance(s, STEP, undefined, speed);
    assert.equal(s.time, 2 * STEP);
  }
});
