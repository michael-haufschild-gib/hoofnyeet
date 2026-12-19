import test from 'node:test';
import assert from 'node:assert/strict';
import { ponyPose } from '../lib/game/art/pose';
import { sample } from '../lib/game/art/spine/timelines';
import sheet from '../lib/game/art/spine/buttercup.json';
import {
  BENT_LEG,
  LEG_HIPS,
  LEG_SIZE,
  artGeometry,
  hoofSupport,
} from '../lib/game/art/geometry';
import { createGame, TRACK, type GameState } from '../lib/game/game-state';

function take(phase: GameState['phase'], count: number, dt: number) {
  const s = createGame();
  s.phase = phase;
  return Array.from({ length: count }, (_, i) => {
    s.time = s.phaseTime = 2 + i * dt;
    s.x = TRACK.start + 4 * i;
    if (phase === 'flight') s.y = -320;
    return ponyPose(s, s.time);
  });
}

function leg(values: number[], i: number) {
  const v = values[i];
  if (v === undefined) assert.fail('Missing leg ' + i);
  return v;
}

function span(values: number[]) {
  return Math.max(...values) - Math.min(...values);
}

void test('each pair of hooves leads and trails independently during a sprint', () => {
  const run = take('runup', 60, 1 / 60);
  for (const first of [0, 2]) {
    const pair = run.map(({ legs }) => leg(legs, first) + leg(legs, first + 1));
    assert.ok(Math.min(...pair) < -0.72 && Math.max(...pair) > 0.72);
  }
  assert.ok(span(run.map((p) => p.headAngle)) > 0.29);
  assert.ok(span(run.map((p) => p.tailAngle)) > 0.62);
});

void test('a rider coasting at the ceiling is still trying to swim through the air', () => {
  const swim = take('flight', 36, 1 / 30);
  for (let i = 0; i < 4; i++)
    assert.ok(span(swim.map((p) => leg(p.legs, i))) > 0.72);
  assert.ok(span(swim.map((p) => p.headAngle)) > 0.26);
  assert.ok(span(swim.map((p) => p.tailAngle)) > 0.65);
  assert.ok(swim.every((p) => !p.bob && !p.bodyAngle));
});

void test('a descending horse reaches for the dirt before the crash rig takes over', () => {
  const s = createGame();
  s.phase = 'flight';
  s.phaseTime = 4.6;
  s.vy = 235;
  s.y = -1;
  const brace = ponyPose(s, s.phaseTime);
  assert.ok(brace.legs.every((a) => Math.abs(a) < 0.28));
  assert.ok(Math.abs(brace.headAngle) < 0.07);
  s.y = -171;
  const reach = ponyPose(s, s.phaseTime);
  assert.ok(reach.legs.some((a) => Math.abs(a) > 1.12));
  assert.ok(Math.abs(reach.headAngle - brace.headAngle) > 0.15);
});

void test('the starter calls three distinct poses even without a running scene clock', () => {
  const s = createGame();
  s.phase = 'countdown';
  const count = [0.25, 0.97, 1.69].map((at) => {
    s.phaseTime = at;
    return ponyPose(s, 0);
  });
  assert.ok(span(count.map((p) => p.headAngle)) > 0.25);
  assert.ok(span(count.map((p) => p.tailAngle)) > 0.46);
});

void test('the skeleton, skin and Rapier joints describe the same horse', () => {
  assert.equal(sheet.skeleton.spine.split('.').slice(0, 2).join('.'), '4.2');
  const skin = sheet.skins[0]?.attachments;
  if (!skin) assert.fail('No Buttercup skin');
  for (const hip of LEG_HIPS) {
    const joint = sheet.bones.find((bone) => bone.name === hip.key);
    assert.equal(joint?.parent, 'body');
    assert.equal(joint?.x, hip.x);
    assert.equal(joint?.y, -hip.y);
    for (const shape of ['straightLeg', 'bentLeg'] as const) {
      const size = shape === 'bentLeg' ? BENT_LEG : LEG_SIZE;
      const hoof: typeof skin.backLeg1.straightLeg = skin[hip.key][shape];
      assert.equal(hoof.width, size.width);
      assert.equal(hoof.height, size.height);
      assert.ok(Math.abs(hoof.y + (0.5 - size.anchorY) * size.height) < 1e-6);
    }
  }
  // Keep unsupported channels or a non-linear easing curve from being
  // exported silently into a sampler that only reads these three timelines.
  for (const play of Object.values(sheet.animations)) {
    for (const limb of Object.values(play.bones)) {
      for (const [name, keys] of Object.entries(limb)) {
        assert.ok(name === 'rotate' || name === 'translate');
        assert.equal(keys[0]?.time, 0);
        let prev = -1;
        for (const k of keys) {
          assert.ok(k.time > prev && !('curve' in k));
          prev = k.time;
        }
      }
    }
    if (!('slots' in play)) continue;
    for (const slot of Object.values(play.slots)) {
      assert.equal(slot.attachment[0]?.time, 0);
      for (const key of slot.attachment)
        assert.ok(key.name === 'straightLeg' || key.name === 'bentLeg');
    }
  }
});

void test('the three loop seams and spring release match, including the current painting', () => {
  assert.deepEqual(sample('gallop', 1), sample('gallop', 0));
  assert.deepEqual(sample('paw', 4.2), sample('paw', 0));
  assert.deepEqual(sample('paddle', 0.82), sample('paddle', 0));
  assert.deepEqual(sample('spring', 0.7), sample('paddle', 0));
});

void test('a folding heel meets the floor on its actual outline, including during a paw', () => {
  let flexes = 0;
  for (const waiting of [false, true]) {
    const s = createGame();
    s.phase = 'runup';
    if (waiting) s.firstRun = 'waiting';
    for (let i = 0; i < 504; i++) {
      s.x = TRACK.start + (waiting ? 0 : i);
      const p = ponyPose(s, i / 120);
      let lowest = -Infinity;
      for (const [n, hip] of LEG_HIPS.entries()) {
        const bent = p.folded & (1 << n);
        if (bent) flexes++;
        const shape = bent ? 'bentLeg' : 'straightLeg';
        const art = bent ? BENT_LEG : LEG_SIZE;
        const angle = leg(p.legs, n) + p.bodyAngle;
        const hipY =
          hip.x * Math.sin(p.bodyAngle) + hip.y * Math.cos(p.bodyAngle);
        for (const [u, v] of artGeometry(shape).hull) {
          if (u === undefined || v === undefined)
            assert.fail('Incomplete hoof');
          const y =
            hipY +
            Math.sin(angle) * (u - 0.5) * art.width +
            Math.cos(angle) * (v - art.anchorY) * art.height;
          lowest = Math.max(y, lowest);
        }
      }
      const support = hoofSupport(
        p.legs,
        p.xScale,
        p.yScale,
        p.bodyAngle,
        undefined,
        p.folded,
      );
      assert.ok(Math.abs(lowest - support) < 1e-6);
    }
  }
  assert.ok(flexes > 500);
});

void test('archives and low-motion playback keep their simpler gait through all phases', () => {
  const s = createGame();
  for (const phase of [
    'countdown',
    'runup',
    'approach',
    'compression',
    'flight',
  ] as const) {
    s.phase = phase;
    s.phaseTime = 0.188;
    const moving = ponyPose(s, 2.45);
    const reduced = ponyPose(s, 2.45, true);
    const legacy = ponyPose({ ...s, contentVersion: 9 }, 2.45);
    assert.deepEqual(reduced, legacy);
    assert.ok(moving.hinged && !legacy.hinged);
    assert.deepEqual(
      moving,
      ponyPose({ ...s, time: 777, sceneTime: 2.45 }, 2.45),
    );
  }
});

void test('JUMP leaves the ground on the hoof that was carrying the rider', () => {
  for (let x = 90; x < 1000; x += 11) {
    const s = createGame();
    s.x = x;
    s.phase = 'runup';
    s.speed = 259;
    s.taps = 3;
    const start = ponyPose(s, 5);
    s.phase = 'approach';
    s.vy = -362;
    s.vx = 912;
    s.launchSpan = TRACK.trampoline - x;
    const lift = ponyPose(s, 5);
    assert.deepEqual(lift.legs, start.legs);
    assert.equal(lift.folded, start.folded);
    assert.equal(lift.headAngle, start.headAngle);
    assert.equal(lift.tailAngle, start.tailAngle);
    assert.equal(lift.bodyAngle, start.bodyAngle);
    s.phaseTime = 0.125;
    s.x = x + s.vx * s.phaseTime;
    assert.notDeepEqual(ponyPose(s, 5.125).legs, start.legs);
  }
});
