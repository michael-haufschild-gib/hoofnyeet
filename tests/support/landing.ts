import { CrashWorld, initPhysics } from '../../lib/game/crash';
import { supportedStomp } from '../../lib/game/catalogue/wreck';
import type { Playbill } from '../../lib/game/acts/casting';
import { modifiers, type WorldId } from '../../lib/game/content';
import assert from 'node:assert/strict';
import {
  applyChallenge,
  type ChallengeRule,
} from '../../lib/game/catalogue/challenge-rules';
import {
  act,
  createClock,
  createGame,
  jumpTarget,
  startGame,
  STEP,
  type GameState,
} from '../../lib/game/simulation';
import {
  boardingOrder,
  passGate,
  untilGate,
} from '../../lib/game/catalogue/crew';
import type { Ability } from '../../lib/game/catalogue/relics';

type Options = {
  world?: WorldId;
  ability?: Ability;
  boss?: boolean;
  catches?: number;
  passives?: readonly string[];
  flips?: number;
  version?: number;
  quality?: number;
  speed?: number;
  seed?: number;
  finale?: Playbill['finale'];
  impact?: Pick<GameState, 'vx' | 'vy' | 'disaster'>;
};

/** Start a rolling, unassisted crash from an isolated renderer fixture. */
export async function rollingDrop() {
  await initPhysics();
  return { ...drop({ version: 11, catches: 0 }), step: STEP };
}

export function drop({
  world = 'farm',
  ability = 'spring',
  boss = false,
  catches = 2,
  passives = [],
  flips = 0,
  version = 8,
  quality,
  speed,
  seed = 490,
  finale = 'carriage',
  impact,
}: Options = {}) {
  const state = createGame();
  let crew = boardingOrder(world, seed);
  for (let i = 0; i < catches; i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.5);
  const equipment = [...passives, ability];
  Object.assign(state, {
    contentVersion: version,
    boss,
    flips,
    world,
    crew,
    seed,
    quality: quality ?? state.quality,
    speed: speed ?? state.speed,
    reactive: true,
    launched: true,
    phase: 'landing',
    landing: 'accordion',
    impactX: 5490,
    distance: 404,
    flightDistance: 404,
    vx: 810,
    vy: 690,
    ...impact,
    ability,
    equipment,
    mod: modifiers(equipment, world),
    bill: { opening: 'solar', apex: 'vortex', finale },
  });
  return { wreck: new CrashWorld(state), state };
}

// Let the real support tick place the print. Tests can check the saved
// round or use the same instant centred on the actual point of impact.
export function supportedLanding(version: 10 | 11) {
  const { state, wreck } = drop({ version, catches: 0 });
  try {
    for (let i = 0; i < 3200; i++) {
      wreck.step(STEP);
      if (!wreck.drain().some((e) => e.sound === 'wallop')) continue;
      const frame = wreck.snapshot();
      const hit = supportedStomp(frame);
      if (!hit) continue;
      state.wreck = frame;
      return {
        state,
        frame: { ...frame, time: hit.at, focusX: hit.x, focusY: hit.y },
      };
    }
    assert.fail('No supported strike in v' + version);
  } finally {
    wreck.dispose();
  }
}

/** A Carnival arrival rounded to the stage pixel. The moving machine
 * can roll Buttercup backwards while the odometer stays at zero. */
export function underMachine(world: 'carnival' | 'afterlife' = 'carnival') {
  return drop({
    version: 10,
    world,
    seed: 5753,
    quality: 1,
    speed: 308.8,
    passives: ['wings', 'magnet', 'ghostly', 'salvage'],
    boss: true,
    finale: 'billiards',
    impact: { vx: 1106, vy: 242, disaster: 2 },
  });
}

/** Gallop to the middle or edge of the bed, or trot without pressing Run. */
export type Approach = 'centre' | 'green' | 'trot';
/** Buttons supplied on a single player frame. */
export type Input = (s: GameState) => void;

/** A returning player gallops at 5 Hz, even at 15 FPS. */
export function takeoff(
  world: WorldId,
  hz: number,
  rule: ChallengeRule,
  approach: Approach = 'centre',
  equipment: string[] = ['spring'],
  version = 10,
) {
  const s = createGame();
  startGame(s);
  const mod = applyChallenge(modifiers(equipment, world), rule);
  Object.assign(s, {
    phaseTime: 1.45,
    contentVersion: version,
    reactive: true,
    world,
    mod,
    equipment,
    flaps: mod.maxFlaps,
    maxFlaps: mod.maxFlaps,
  });
  const clock = createClock();
  for (let i = 0; i < 16 * hz && s.phase !== 'flight'; i++) {
    if (s.phase === 'runup') {
      if (approach !== 'trot' && s.phaseTime + 1e-8 >= s.taps / 5)
        act(s, 'primary');
      const target = jumpTarget(s);
      const aim =
        approach === 'green'
          ? target.start
          : Math.min(target.center, target.end - s.speed * 0.16);
      if (target.ready && s.x + s.speed / (2 * hz) >= aim) act(s, 'secondary');
    }
    clock.advance(s, 1 / hz);
  }
  assert.equal(s.phase, 'flight', world + ' missed the bed');
  assert.equal(s.flaps, rule === 'one-flap' ? 1 : 3);
  return s;
}

/** Follow one flight from a real physics tick to impact. */
export function follow(from: GameState, hz: number, press: Input) {
  const s = { ...from, rings: [...from.rings], events: [] };
  const clock = createClock();
  for (let i = 0; i < hz * 24 && s.phase === 'flight'; i++) {
    press(s);
    clock.advance(s, 1 / hz);
  }
  assert.equal(s.phase, 'landing');
  assert.equal(s.failed, false);
  return s;
}

/** Spin once on the first frame matching the condition. */
export function singleRoll(when: (s: GameState) => boolean): Input {
  return (s) => {
    if (!s.flipActive && !s.flips && when(s)) act(s, 'secondary');
  };
}
