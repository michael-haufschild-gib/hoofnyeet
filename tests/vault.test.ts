import test from 'node:test';
import assert from 'node:assert/strict';
import { controlPair } from '../app/arcade/pads';
import { ponyPose } from '../lib/game/art/pose';
import { launchPower } from '../lib/game/catalogue/encores/runway';
import { flightFace } from '../lib/game/equipment/expressions';
import {
  act,
  createGame,
  jumpTarget,
  PHYSICS,
  startGame,
  stepGame,
  TRACK,
  type Action,
  type GameState,
} from '../lib/game/simulation';

function leap(version = 10, gallop = true) {
  const s = createGame();
  Object.assign(s, { phase: 'runup', reactive: true, contentVersion: version });
  if (gallop) act(s, 'primary');
  act(s, 'secondary');
  return s;
}

function launch(s: GameState) {
  while (s.phase === 'approach' || s.phase === 'compression') stepGame(s);
  assert.equal(s.phase, 'flight');
  assert.equal(s.quality, 1);
  assert.equal(s.flaps, s.maxFlaps);
  assert.equal(s.taps, 1);
  assert.ok(Math.abs(s.x - TRACK.trampoline) < 1e-7);
  return s;
}

void test('buck and bite work all the way down to the bed without changing the arc or spending wings', () => {
  for (const late of [true, false]) {
    const bare = leap(),
      buck = leap(),
      bite = leap();
    for (const s of [bare, buck, bite]) {
      if (late) while (s.phase === 'approach') stepGame(s);
      const { primary, secondary } = controlPair(s, true);
      assert.equal(primary.label, 'BUCK');
      assert.equal(secondary.label, 'BITE');
      for (const pad of [primary, secondary]) {
        assert.equal(pad.disabled, false);
        assert.equal(pad.fill, undefined);
      }
    }
    act(buck, 'primary');
    act(bite, 'secondary');
    assert.equal(buck.vx, bare.vx);
    assert.equal(bite.vy, bare.vy);
    assert.equal(buck.events.at(-1)?.sound, 'mule-bell');
    assert.equal(bite.events.at(-1)?.sound, 'teethchomp');
    for (const s of [bare, buck, bite]) launch(s);
    assert.ok(buck.vx > bare.vx && buck.vx > bite.vx);
    assert.ok(bite.vy < bare.vy && bite.vy < buck.vy);
    assert.ok(launchPower(buck) > launchPower(bare));
    assert.ok(launchPower(bite) > launchPower(bare));
    assert.equal(controlPair(bite, false).primary.label, 'FLAP');
  }
});

void test('a double press is real, repeated keys, held gallops and duplicate events cannot farm launch energy', () => {
  const s = leap();
  const bare = launch(leap());
  act(s, 'primary', true);
  s.paused = true;
  act(s, 'secondary');
  assert.equal(Boolean(s.vault), false);
  assert.equal(controlPair(s, false).primary.disabled, true);
  s.paused = false;
  for (let i = 0; i < 5; i++) {
    act(s, 'primary');
    act(s, 'secondary');
  }
  const first = s.vault;
  assert.equal(first?.bucks, 1);
  assert.equal(first?.bites, 1);
  for (let i = 0; i < 85; i++) {
    stepGame(s);
    act(s, 'primary');
    act(s, 'secondary');
  }
  assert.equal(first?.bucks, 1);
  assert.equal(first?.bites, 1);
  assert.equal(s.vault?.bucks, 86);
  assert.equal(s.vault?.bites, 86);
  for (const name of ['mule-bell', 'teethchomp']) {
    const plays = s.events.filter((e) => e.sound === name);
    assert.ok(plays.length > 1 && plays.length <= 3);
  }
  launch(s);
  assert.ok(s.vx > bare.vx && s.vx <= bare.vx + 65);
  assert.ok(s.vy < bare.vy && s.vy >= bare.vy - 15);
  assert.ok(launchPower(s) <= 1);
  startGame(s);
  assert.equal(Boolean(s.vault), false);
});

void test('a giant kick and a bite have distinct body language and reproduce on a captured pose', () => {
  function reaction(action: Action) {
    const s = leap();
    act(s, action);
    for (let i = 0; i < 12; i++) stepGame(s);
    const pose = ponyPose(s, s.time);
    const played = { ...s, sceneTime: s.time, time: 5.2 };
    assert.deepEqual(ponyPose(played, s.time), pose);
    assert.equal(flightFace(played), flightFace(s));
    return { pose, face: flightFace(s) };
  }
  const boot = reaction('primary');
  const jaws = reaction('secondary');
  assert.ok((boot.pose.legs[1] ?? 0) > 1);
  assert.ok(jaws.pose.headAngle < -0.23);
  assert.notEqual(boot.face, jaws.face);
  assert.notEqual(boot.pose.bodyAngle, jaws.pose.bodyAngle);
});

void test('RUN saves an early JUMP at every airborne tick without moving the pony or redoing the jump', () => {
  for (const nearPost of [false, true]) {
    const hop = createGame();
    Object.assign(hop, { phase: 'runup', reactive: true, contentVersion: 10 });
    if (nearPost) hop.x = jumpTarget(hop).start - 0.01;
    act(hop, 'secondary');
    while (hop.phase === 'approach') {
      const s = { ...hop, events: [...hop.events] };
      act(s, 'primary');
      assert.equal(s.x, hop.x);
      assert.equal(s.y, hop.y);
      assert.equal(s.phaseTime, hop.phaseTime);
      assert.equal(s.launchSpan, TRACK.trampoline - hop.x);
      assert.equal(s.speed, hop.speed + PHYSICS.tapBoost);
      assert.equal(s.vault, undefined);
      assert.deepEqual(
        s.events.map((e) => e.kind),
        ['jump', 'tap'],
      );
      assert.equal(controlPair(s, true).primary.label, 'BUCK');
      assert.equal(controlPair(s, true).secondary.label, 'BITE');
      launch(s);
      stepGame(hop);
    }
    assert.equal(hop.jumpMiss, 'early');
  }
});

void test('only a fresh RUN can rescue a false start', () => {
  const s = leap(10, false);
  const pads = controlPair(s, false);
  assert.equal(pads.primary.label, 'RUN');
  assert.equal(pads.primary.hot, true);
  assert.equal(pads.primary.disabled, false);
  assert.equal(pads.primary.fill, undefined);
  assert.equal(pads.secondary.label, 'JUMP');
  assert.equal(pads.secondary.disabled, true);
  s.paused = true;
  assert.equal(controlPair(s, true).primary.disabled, true);
  act(s, 'primary');
  s.paused = false;
  while (s.phase === 'approach') {
    act(s, 'primary', true);
    act(s, 'secondary');
    stepGame(s);
  }
  act(s, 'primary');
  assert.equal(s.taps, 0);
  assert.equal(s.jumpMiss, 'early');
  assert.equal(s.failed, true);
  assert.equal(s.launched, false);
  assert.equal(s.vault, undefined);
});

void test('a zero-tap jump near the post already has BUCK and BITE', () => {
  const s = createGame();
  Object.assign(s, { phase: 'runup', reactive: true, contentVersion: 10 });
  s.x = jumpTarget(s).start;
  act(s, 'secondary');
  const { vx, vy } = s;
  assert.equal(controlPair(s, true).primary.label, 'BUCK');
  act(s, 'primary');
  act(s, 'secondary');
  assert.equal(s.vault?.bucks, 1);
  assert.equal(s.vault?.bites, 1);
  assert.equal(s.taps, 0);
  assert.equal(s.vx, vx);
  assert.equal(s.vy, vy);
});

void test('archived courses keep an early jump unpowered with or without a stride', () => {
  for (const version of [7, 8, 9]) {
    for (const gallop of [false, true]) {
      const s = leap(version, gallop);
      const pads = controlPair(s, false);
      assert.equal(pads.primary.disabled, true);
      assert.equal(pads.secondary.disabled, true);
      act(s, 'primary');
      act(s, 'secondary');
      assert.equal(s.taps, Number(gallop));
      assert.equal(s.vault, undefined);
      while (s.phase === 'approach') stepGame(s);
      assert.equal(s.failed, true);
      assert.equal(s.launched, false);
    }
  }
});
