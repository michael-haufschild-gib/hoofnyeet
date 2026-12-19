import { applyChallenge } from '../../lib/game/catalogue/challenge-rules';
import { untilGate } from '../../lib/game/catalogue/crew';
import { modifiers, type WorldId } from '../../lib/game/content';
import { canSpiral, hornDelay } from '../../lib/game/crew/flight';
import {
  act,
  createClock,
  createGame,
  PHYSICS,
  startGame,
  TRACK,
  type GameState,
} from '../../lib/game/simulation';

/** A perfect trampoline arrival with the selected extra kit and rules. */
export function takeoff(world: WorldId, equipment: string[], clipped: boolean) {
  const game = createGame();
  startGame(game);
  const mod = applyChallenge(
    modifiers(equipment, world),
    clipped ? 'one-flap' : 'standard',
  );
  Object.assign(game, {
    phase: 'compression',
    phaseTime: TRACK.compressionTime,
    x: TRACK.trampoline,
    speed: 300,
    quality: 0.95,
    reactive: true,
    world,
    equipment,
    mod,
    flaps: mod.maxFlaps,
    maxFlaps: mod.maxFlaps,
  });
  return game;
}

// Leave rolls one and two distinct in the Office. The third comes from a
// low spiral, still available on the one-flap rule and with beans equipped.
function flap(s: GameState) {
  if (s.world === 'gut' || s.flapCooldown > 0) return;
  if (s.world === 'office') {
    if (s.flips === 0) return;
    if (s.flips === 1 && s.flipProgress < 0.2) return;
  }
  const reserve = s.world === 'reef' ? 1 : 0;
  if (s.flaps > reserve) act(s, 'primary');
}

function lesson(s: GameState) {
  const gate = s.crew?.gate ?? 0;
  const until = untilGate(gate, s.phaseTime);
  const low = ['opera', 'office', 'afterlife'].includes(s.world);
  flap(s);
  if (low && gate >= 2) {
    if (!s.flaps && canSpiral(s) && !s.routine?.counts.spiral)
      act(s, 'secondary');
    return;
  }
  const limit = s.world === 'gut' ? 1 : s.world === 'moon' ? 4 : 3;
  if (
    gate < limit &&
    !s.flipActive &&
    until <= (PHYSICS.flipTime * s.mod.flip) / 2
  )
    act(s, 'secondary');
  if (
    s.world === 'clock' &&
    s.flipActive &&
    !s.flaps &&
    hornDelay(s) <= 0 &&
    until < 0.17
  )
    act(s, 'primary');
}

/** Play the actual airborne stamp lesson at a chosen input cadence. */
export function flyLesson(
  world: WorldId,
  gear: string[],
  one: boolean,
  hz: number,
) {
  const game = takeoff(world, gear, one);
  const clock = createClock();
  for (let frame = 0; frame < hz * 24 && game.phase !== 'landing'; frame++) {
    if (game.phase === 'flight') lesson(game);
    clock.advance(game, 1 / hz);
  }
  return game;
}

/** A bumpy launch followed by alternating thumbs, with no targeting or release at touchdown. */
export function flyLoose(
  world: WorldId,
  hz: number,
  one: boolean,
  gap: number,
) {
  const game = takeoff(world, ['spring'], one);
  game.speed = 185;
  game.quality = 0.4;
  game.boss = true;
  const clock = createClock();
  const interval = (gap * hz) / 15;
  for (let frame = 0; frame < hz * 24 && game.phase !== 'landing'; frame++) {
    if (game.phase === 'flight' && frame % interval === 1)
      act(game, frame % (2 * interval) === 1 ? 'secondary' : 'primary');
    clock.advance(game, 1 / hz);
  }
  return game;
}
