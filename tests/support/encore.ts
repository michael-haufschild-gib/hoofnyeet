import assert from 'node:assert/strict';
import { CrashWorld } from '../../lib/game/crash';
import { aimAt, bankCue } from '../../lib/game/catalogue/encores/banking';
import {
  boardingOrder,
  passGate,
  untilGate,
} from '../../lib/game/catalogue/crew';
import { modifiers, type WorldId } from '../../lib/game/content';
import {
  STEP,
  act,
  createGame,
  type GameState,
} from '../../lib/game/simulation';

/** Legacy kicks and calls with an optional boarding queue. */
export function wreck(
  world: WorldId,
  catches: number,
  boss = false,
  failed = false,
) {
  const s = createGame();
  let crew = boardingOrder(world, 338);
  for (let i = 0; i < catches; i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.46);
  Object.assign(s, {
    contentVersion: 7,
    seed: 338,
    vx: 580,
    vy: 500,
    impactX: 3210,
    landing: 'accordion',
    boss,
    world,
    equipment: ['spring'],
    ability: 'spring',
    mod: modifiers(['spring'], world),
    phase: 'landing',
    crew,
    failed,
  });
  return new CrashWorld(s);
}

/** Step real physics to a crash-clock time. */
export function until(c: CrashWorld, time: number) {
  while (c.elapsed + 0.00001 < time) c.step(STEP);
}

/** Play SPLAT to keep a late decision live without spending a bounce or
 * its pot. A motionless, untouched pile now gets the shoe much sooner. */
export function tumbleUntil(c: CrashWorld, time: number) {
  while (c.elapsed + 0.00001 < time) {
    c.action('special');
    until(c, Math.min(time, c.elapsed + 1.15));
    assert.equal(c.snapshot().show?.stomp, undefined);
  }
}

/** Aim for this ring's lit star at the nearest 15 Hz input frame. */
export function untilGold(c: CrashWorld, index: number) {
  const bank = c.snapshot().show?.bank;
  if (!bank) assert.fail('Missing live ring target');
  assert.equal(bank.state, 'live');
  assert.equal(bank.turn, index);
  until(c, Math.round(aimAt(bank) * 15) / 15);
  const cue = bankCue(bank, c.elapsed);
  assert.ok(cue?.ready && cue.perfect);
}

/** Exhaust the three opening punts so pulses can be played. */
export function spendKicks(c: CrashWorld) {
  for (let i = 0; i < 3; i++) {
    until(c, i * 0.42);
    c.action('primary');
  }
  assert.equal(c.snapshot().kicks, 0);
  c.drain();
}

/** Two-button flight choices for each local challenge, including a second-gate duet after spending a stock set of flaps. */
export function localTrick(s: GameState) {
  const gate = untilGate(s.crew?.gate ?? 0, s.phaseTime);
  switch (s.world) {
    case 'morgue':
    case 'flume':
    case 'aviary':
    case 'crypt':
    case 'noon':
    case 'nebula':
      if (s.flaps && !s.flapCooldown) act(s, 'primary');
      // Catch passengers by putting each gate inside its own roll.
      if (!s.flipActive && ((gate > 0 && gate < 0.42) || s.world === 'crypt'))
        act(s, 'secondary');
      break;
    case 'glue':
    case 'chapel':
    case 'vault':
    case 'radio':
    case 'hatchery':
    case 'uranus':
      if (s.flaps && !s.flapCooldown) act(s, 'primary');
      if (!s.flipActive) act(s, 'secondary');
      break;
    case 'reef':
      if (s.flaps > 1 && !s.flapCooldown) act(s, 'primary');
      break;
    case 'feast':
      if (gate > 0 && gate < 0.42 && !s.flipActive) act(s, 'secondary');
      break;
    case 'jurassic':
      if (!s.flipActive && s.flips < 3) act(s, 'secondary');
      break;
    case 'opera':
      if (!s.flipActive && !s.flips && s.vy > 0 && s.y >= -210)
        act(s, 'secondary');
      break;
    case 'gut':
      if (!s.flipActive && !s.flips) act(s, 'secondary');
      break;
    case 'clock':
      if (s.flaps && !s.flapCooldown) act(s, 'primary');
      if (s.crew?.gate !== 1) return;
      if (!s.flipActive && gate < 0.42) act(s, 'secondary');
      if (gate < 0.18 && s.crew.honkAt < 0) act(s, 'primary');
      break;
  }
}
