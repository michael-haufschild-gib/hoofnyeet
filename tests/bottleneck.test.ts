import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

type Hand = Parameters<typeof drop>[0];

function drive(setup: Hand, throttle: boolean) {
  const { wreck } = drop({
    ...setup,
    version: 9,
    speed: 310,
    catches: 2,
    finale: 'carriage',
  });
  let slow = 0,
    longest = 0,
    furthest = 0;
  const cues = new Set<string>();
  try {
    const origin = wreck.snapshot().focusX;
    for (let tick = 0; tick < 2050; tick++) {
      if (throttle && tick % 19 === 0) wreck.action('primary');
      if (throttle && tick % 24 === 0) wreck.action('secondary');
      wreck.step(STEP);
      if (tick % 6 !== 5) continue;
      const frame = wreck.snapshot();
      if (frame.show?.bank?.state !== 'live') break;
      const progress = frame.focusX - origin;
      if (progress > furthest + 8) {
        furthest = progress;
        slow = 0;
      } else longest = Math.max(longest, ++slow);
      for (const entry of frame.sketches ?? []) cues.add(entry.effect);
    }
    return { longest: longest / 20, metres: furthest / 10, cues };
  } finally {
    wreck.dispose();
  }
}

void test('a driven germ cannot pin a gold launch through three consecutive boosts', async () => {
  await initPhysics();
  const result = drive(
    {
      world: 'gut',
      ability: 'frog',
      passives: ['magnet', 'eyes', 'balloon'],
      seed: 336693,
      quality: 0.86,
    },
    true,
  );
  assert.ok(result.longest < 0.76, 'pinned for ' + result.longest + 's');
  assert.ok(result.metres > 1550, 'stuck at ' + result.metres + 'm');
});

void test('when the rider has become a hay bale, even an enormous eye has to let it go', async () => {
  await initPhysics();
  const result = drive(
    {
      world: 'farm',
      ability: 'ghost',
      passives: ['defib', 'valve', 'pepper'],
      seed: 588210,
      quality: 0.17,
    },
    false,
  );
  assert.ok(result.longest < 0.76, 'pinned for ' + result.longest + 's');
});
