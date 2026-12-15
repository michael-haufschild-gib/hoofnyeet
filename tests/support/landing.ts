import { CrashWorld } from '../../lib/game/crash';
import type { Playbill } from '../../lib/game/acts/casting';
import { modifiers, type WorldId } from '../../lib/game/content';
import { createGame } from '../../lib/game/simulation';
import {
  boardingOrder,
  passGate,
  untilGate,
} from '../../lib/game/catalogue/crew';
import type { Ability } from '../../lib/game/catalogue/relics';

type Options = {
  world?: WorldId;
  ability?: Ability;
  catches?: number;
  passives?: readonly string[];
  flips?: number;
  version?: number;
  quality?: number;
  speed?: number;
  seed?: number;
  finale?: Playbill['finale'];
};

export function drop({
  world = 'farm',
  ability = 'spring',
  catches = 2,
  passives = [],
  flips = 0,
  version = 8,
  quality,
  speed,
  seed = 490,
  finale = 'carriage',
}: Options = {}) {
  const state = createGame();
  let crew = boardingOrder(world, seed);
  for (let i = 0; i < catches; i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.5);
  const equipment = [...passives, ability];
  Object.assign(state, {
    contentVersion: version,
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
    ability,
    equipment,
    mod: modifiers(equipment, world),
    bill: { opening: 'solar', apex: 'vortex', finale },
  });
  return { wreck: new CrashWorld(state), state };
}
