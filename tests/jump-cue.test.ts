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
