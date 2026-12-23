import assert from 'node:assert/strict';
import test from 'node:test';
import { padClock } from '../app/arcade/in-field/pad-clock';
import { controlPair } from '../app/arcade/pads';
import { vaultActive } from '../lib/game/acts/vault';
import {
  GOLD_RADIUS,
  launchPercent,
} from '../lib/game/catalogue/encores/runway';
import { modifiers, WORLDS, type WorldId } from '../lib/game/content';
import { sceneRate } from '../lib/game/data/motion-clock';
import { AIR_TIME } from '../lib/game/data/takeoff';
import {
  act,
  canSaveJump,
  createClock,
  createGame,
  jumpTarget,
  PHYSICS,
  STEP,
  stepGame,
  TRACK,
  type GameState,
} from '../lib/game/simulation';
import { specialPad } from '../lib/game/special/pad';
import { gallopToStar } from './support/takeoff';

const jumps = ['secondary', 'special'] as const;
const post = TRACK.trampoline - TRACK.width / 2;
type Jump = (typeof jumps)[number];

function runner(speed: number, x = TRACK.start) {
  const s = createGame();
  s.reactive = true;
  s.phase = 'runup';
  s.x = x;
  s.speed = speed;
  s.taps = 1;
  return s;
}

function commit(s: GameState, jump: Jump) {
  const { x, speed } = s;
  act(s, jump);
  stepGame(s);
  assert.equal(s.phase, 'approach');
  assert.equal(s.vx, speed);
  assert.equal(s.vy, PHYSICS.jump + PHYSICS.approachGravity * STEP);
  assert.equal(s.x, x + speed * STEP);
  assert.equal(canSaveJump(s), false);
}

function resolve(s: GameState) {
  for (let i = 0; i < 100 && s.phase === 'approach'; i++) stepGame(s);
  assert.notEqual(s.phase, 'approach');
}

void test('YEET and JUMP reach the bed and leave it on the same display frame', () => {
  for (const hz of [15, 30, 60, 90, 120, 144]) {
    const ordinary = runner(304, 915.4);
    const middle = runner(304, 915.4);
    const a = createClock(),
      b = createClock();
    act(ordinary, 'secondary');
    act(middle, 'special');
    for (let frame = 0; frame < hz && !ordinary.launched; frame++) {
      a.advance(ordinary, 1 / hz, undefined, sceneRate);
      b.advance(middle, 1 / hz, undefined, sceneRate);
      assert.equal(middle.phase, ordinary.phase, hz + ' Hz');
      assert.equal(middle.phaseTime, ordinary.phaseTime, hz + ' Hz');
    }
    assert.equal(ordinary.launched, true);
    assert.equal(middle.quality, ordinary.quality);
    assert.equal(middle.takeoffError, ordinary.takeoffError);
  }
});

void test('one RUN cannot launch from the gate, and mashing all three buttons cannot rescue the hop', () => {
  for (const button of jumps) {
    for (const taps of [0, 1, 28]) {
      const s = createGame();
      s.reactive = true;
      Object.assign(s, { phase: 'runup' });
      for (let i = 0; i < taps; ++i) act(s, 'primary');
      commit(s, button);
      assert.equal(s.launchSpan, undefined);
      assert.equal(vaultActive(s), false);
      assert.equal(specialPad(s), undefined);
      while (s.phase === 'approach') {
        for (const key of ['primary', ...jumps] as const) act(s, key);
        stepGame(s);
      }
      assert.equal(s.taps, taps);
      assert.equal(s.jumpMiss, 'early');
      assert.equal(s.launched, false);
      assert.equal(s.distance, 0);
      assert.equal(s.events.filter((e) => e.kind === 'jump').length, 1);
      assert.equal(
        s.events.some((e) => e.kind === 'bounce'),
        false,
      );
      assert.equal(s.savedHop, undefined);
    }
  }
});

void test('the green lane begins at the first possible natural contact at every reachable speed', () => {
  for (let speed = PHYSICS.minSpeed; speed <= PHYSICS.maxSpeed; ++speed) {
    const gate = jumpTarget(runner(speed));
    assert.equal(gate.guided, false);
    assert.equal(gate.end, post);
    assert.ok(Math.abs(gate.start + speed * AIR_TIME - post) < 1e-8);
    for (const button of jumps) {
      for (const x of [gate.start - 0.001, gate.start, post - 0.001]) {
        const s = runner(speed, x);
        const yes = x >= gate.start;
        assert.equal(jumpTarget(s).ready, yes);
        assert.equal(controlPair(s, true).secondary.hot, yes);
        const rail = padClock(s);
        if (!rail) assert.fail('The green lane must also appear on JUMP');
        assert.equal(rail.eye >= rail.green.left, yes);
        commit(s, button);
        assert.equal(vaultActive(s), yes);
        resolve(s);
        if (!yes) {
          assert.equal(s.jumpMiss, 'early');
          continue;
        }
        assert.equal(s.phase, 'compression');
        assert.ok(Math.abs(s.x - (x + speed * AIR_TIME)) < 1e-7);
        assert.ok(
          Math.abs((s.takeoffError ?? Infinity) - (x - gate.center)) < 1e-6,
        );
      }
    }
  }
});

void test('the post eats a galloping horse that leaves it too late, even if either jump is pressed afterwards', () => {
  const s = runner(PHYSICS.minSpeed);
  gallopToStar(s);
  while (s.phase === 'runup') stepGame(s);
  for (const button of jumps) act(s, button);
  stepGame(s);
  assert.equal(s.phase, 'landing');
  assert.equal(s.jumpMiss, 'post');
  assert.equal(s.launched, false);
  assert.equal(s.special, undefined);
});

function launch(
  speed: number,
  error: number,
  button: Jump,
  mash: boolean,
  world: WorldId = 'farm',
  equipment: string[] = [],
) {
  const s = runner(speed);
  s.world = world;
  s.equipment = equipment;
  s.mod = modifiers(equipment, world);
  s.x = jumpTarget(s).center + error;
  commit(s, button);
  for (let i = 0; i < 140 && !s.launched; ++i) {
    if (mash) {
      act(s, 'primary');
      act(s, 'secondary');
    }
    stepGame(s);
  }
  assert.equal(s.phase, 'flight');
  assert.ok(Math.abs((s.takeoffError ?? Infinity) - error) < 1e-7);
  assert.equal(s.events.filter((e) => e.kind === 'bounce').length, 1);
  return s;
}

function coast(s: GameState) {
  for (let tick = 0; tick < 1600 && s.phase === 'flight'; ++tick) stepGame(s);
  assert.equal(s.phase, 'landing');
  return s.flightDistance;
}

void test('closer hits earn height, speed, carry and flight distance with or without vault tricks', () => {
  for (const mash of [true, false])
    for (const button of jumps) {
      for (const side of [-1, 1]) {
        let last = { vx: 0, vy: 0, power: -1, distance: 0 };
        for (const error of [75, 54, 34, GOLD_RADIUS + 0.1, 0]) {
          const s = launch(PHYSICS.maxSpeed, error * side, button, mash);
          const { vx, vy } = s;
          const power = launchPercent(s);
          assert.equal(power === 100, error === 0);
          assert.ok(vx > last.vx && vy < last.vy && power > last.power);
          assert.ok(coast(s) > last.distance);
          last = { vx, vy, power, distance: s.flightDistance };
        }
      }
      const fast = launch(310, 0, button, mash);
      const slow = launch(190, 0, button, mash);
      assert.ok(fast.vx > slow.vx && fast.vy < slow.vy);
      assert.ok(launchPercent(fast) > launchPercent(slow));
    }
});

void test('a ring grazing the jetstream cannot pay a second boost for a worse takeoff', () => {
  // The first arc reaches the exact ceiling. The other three can brush
  // a hoop just as gravity starts pulling the hooves out of the stream.
  for (const [world, speed, button, mash] of [
    ['feast', 260, 'secondary', false],
    ['candy', 310, 'special', true],
    ['opera', 305, 'secondary', true],
    ['aviary', 305, 'secondary', true],
  ] as const) {
    for (const side of [-1, 1]) {
      let better = Infinity;
      for (const dx of [0, 2, 4]) {
        const s = launch(speed, dx * side, button, mash, world);
        const distance = coast(s);
        assert.deepEqual(s.rings, [0, 1, 2]);
        assert.equal(
          s.events.filter((e) => e.kind === 'glide').length,
          1,
          world,
        );
        assert.ok(distance < better, world);
        better = distance;
      }
    }
  }
});

void test('a clean YEET never loses to a weaker spring by sailing over the last delivery ring', () => {
  for (const { id } of WORLDS) {
    for (const gear of [[], ['tailwind']]) {
      const flight = (offset: number) =>
        coast(launch(310, offset, 'special', true, id, gear));
      const bullseye = flight(0);
      for (const offset of [-12, 12]) {
        assert.ok(
          bullseye > flight(offset),
          id + ' with ' + gear.join() + ' at ' + offset,
        );
      }
    }
  }
});
