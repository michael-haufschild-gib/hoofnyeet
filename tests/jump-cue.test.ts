import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  createGame,
  jumpTarget,
  PHYSICS,
  STEP,
  stepGame,
  TRACK,
} from '../lib/game/simulation';

void test('a pony at walking pace gets a full reaction window before the solid trampoline lip', () => {
  const s = createGame();
  s.phase = 'runup';
  s.x = 880;
  let ready = 0;
  while (s.phase === 'runup') {
    if (jumpTarget(s).ready) ready += STEP;
    stepGame(s);
  }
  assert.equal(s.failed, true);
  assert.ok(ready >= 0.39, `only ${ready} seconds of green`);
});

void test('the green stripe leads to the real bed and stops before the solid lip at every speed', () => {
  for (let speed = PHYSICS.minSpeed; speed <= PHYSICS.maxSpeed; speed += 5) {
    const target = jumpTarget({ x: 0, speed });
    const edge = TRACK.trampoline - TRACK.width / 2;
    assert.ok(target.end <= edge);
    assert.ok((target.end - target.start) / speed > 0.37);
    for (const x of [target.start + 0.001, target.end - 0.001]) {
      assert.equal(jumpTarget({ x, speed }).ready, true);
      const s = createGame();
      Object.assign(s, { phase: 'runup', speed, x });
      act(s, 'secondary');
      while (s.phase === 'approach') stepGame(s);
      assert.equal(s.phase, 'compression', speed + ' starts ' + x);
      assert.ok(s.x >= edge);
      assert.ok(s.x <= edge + TRACK.width);
    }
  }
});

void test('archived v10 only, after a single RUN tap every jump from the start to the lip launches, even with wildly different speeds', () => {
  const post = TRACK.trampoline - TRACK.width / 2;
  for (const speed of [PHYSICS.minSpeed, 179, 245, PHYSICS.maxSpeed]) {
    for (const x of [TRACK.start, 220, 560, 810, 900, 1007, post - 0.01]) {
      const s = createGame();
      Object.assign(s, {
        phase: 'runup',
        contentVersion: 10,
        reactive: true,
        x,
      });
      act(s, 'primary');
      s.speed = speed;
      const before = s.x;
      act(s, 'secondary');
      assert.equal(s.phase, 'approach');
      assert.equal(s.x, before);
      assert.ok(s.vx > 0 && s.vy < 0);
      let high = 0;
      for (let i = 0; i < 168 && s.phase === 'approach'; i++) {
        const from = s.x;
        stepGame(s);
        high = Math.max(high, -s.y);
        assert.ok(s.x >= from && s.x - from < 10, 'swept, continuous jump');
      }
      const label = speed + ' m/s at ' + x;
      assert.ok(high > -TRACK.surface, label);
      assert.equal(s.phase, 'compression', label);
      assert.ok(Math.abs(s.x - TRACK.trampoline) < 0.001, label);
      assert.equal(s.quality, 1, label);
      assert.equal(s.events.filter((e) => e.kind === 'jump').length, 1);
    }
  }
});

void test('v10 jump cue lasts a full casual reaction, archived jumps and intentional false starts still play', () => {
  for (const speed of [95, 204, 310]) {
    const s = createGame();
    Object.assign(s, {
      phase: 'runup',
      contentVersion: 10,
      reactive: true,
      speed,
    });
    const gate = jumpTarget(s);
    assert.ok((gate.end - gate.start) / speed >= 0.85);
    s.x = gate.start + 0.1;
    act(s, 'secondary');
    while (s.phase === 'approach') stepGame(s);
    assert.equal(s.phase, 'compression');
  }
  for (const version of [8, 9, 10]) {
    const s = createGame();
    Object.assign(s, {
      phase: 'runup',
      reactive: true,
      contentVersion: version,
    });
    if (version < 10) act(s, 'primary');
    act(s, 'secondary');
    while (s.phase === 'approach') stepGame(s);
    assert.equal(s.jumpMiss, 'early', 'v' + version);
  }
});
