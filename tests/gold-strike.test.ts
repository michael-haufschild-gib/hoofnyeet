import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLD_RADIUS,
  launchPercent,
  goldBand,
} from '../lib/game/catalogue/encores/runway';
import {
  createGame,
  act,
  PHYSICS,
  jumpTarget,
  stepGame,
} from '../lib/game/simulation';

function takeoff(offset: number, speed = PHYSICS.maxSpeed, version = 9) {
  const s = createGame();
  s.contentVersion = version;
  Object.assign(s, { phase: 'runup' });
  s.speed = speed;
  s.x = jumpTarget(s).center + offset;
  act(s, 'secondary');
  while (s.phase === 'approach') stepGame(s);
  assert.equal(s.phase, 'compression');
  return s;
}

void test('press at either gold boundary gives the same exact strike on a fixed tick and a matching verdict', () => {
  for (const side of [-1, 1]) {
    const edge = takeoff(side * GOLD_RADIUS);
    assert.equal(launchPercent(edge), 100);
    assert.ok(Math.abs((edge.takeoffError ?? 0) - side * GOLD_RADIUS) < 1e-6);
    assert.equal(edge.events.at(-1)?.sound, 'whoop');
    const near = takeoff(side * (GOLD_RADIUS + 0.01));
    assert.equal(launchPercent(near), 99);
    assert.equal(
      near.events.some((x) => x.sound === 'whoop'),
      false,
    );
    assert.equal(takeoff(side * 67).events.at(-1)?.sound, 'fumble');
    assert.equal(takeoff(side * 67, 310, 8).events.at(-1)?.kind, 'jump');
  }
});

void test('all speeds match the marked target with equal energy on either side of the centre', () => {
  for (let speed = PHYSICS.minSpeed; speed <= PHYSICS.maxSpeed; speed++) {
    const gate = jumpTarget({ speed, x: 0 });
    const band = goldBand(gate);
    if (!band) {
      assert.ok(gate.end <= gate.center - GOLD_RADIUS);
      continue;
    }
    const on = takeoff((band.left + band.right) / 2 - gate.center, speed);
    assert.equal(on.events.at(-1)?.sound, 'whoop');
    if (gate.end < gate.center + 42) continue;
    const early = takeoff(-42, speed),
      late = takeoff(42, speed);
    assert.ok(Math.abs(early.quality - late.quality) < 1e-6);
    assert.ok(launchPercent(on) > launchPercent(early));
  }
});
