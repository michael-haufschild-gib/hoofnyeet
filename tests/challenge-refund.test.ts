import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers } from '../lib/game/content';
import {
  act,
  createGame,
  PHYSICS,
  STEP,
  stepGame,
  TRACK,
} from '../lib/game/simulation';

for (const rule of ['one-flap', 'standard'] as const) {
  void test(`${rule} enforces its flap allowance after an ovation-worthy routine`, () => {
    const equipment = ['acrobat', 'confetti'];
    const mod = applyChallenge(modifiers(equipment), rule);
    const s = createGame();
    Object.assign(s, {
      phase: 'compression',
      x: TRACK.trampoline,
      speed: PHYSICS.maxSpeed,
      quality: 1,
      equipment,
      mod,
      maxFlaps: mod.maxFlaps,
      flaps: mod.maxFlaps,
    });

    let flightTick = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      if (s.phase === 'flight') {
        if (!s.flipActive) act(s, 'secondary');
        if (flightTick++ === 12) act(s, 'primary');
      }
      stepGame(s);
      if (Object.keys(s.routine!.counts).length >= 3) break;
    }

    assert.equal(s.phase, 'flight');
    assert.equal(Object.keys(s.routine!.counts).length, 3);
    assert.equal(s.flapCooldown, 0);
    const refunds = rule === 'standard' ? 1 : 0;
    assert.equal(s.flaps, mod.maxFlaps - 1 + refunds);
    assert.equal(
      s.events.filter((e) => e.sound === 'organ-applause').length,
      refunds,
    );
    act(s, 'primary');
    assert.equal(s.events.filter((e) => e.kind === 'flap').length, 1 + refunds);
  });
}
