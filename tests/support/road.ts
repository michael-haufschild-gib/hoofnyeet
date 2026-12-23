import type { TestContext } from 'node:test';
import type { GameState } from '../../lib/game/game-state';
import { RoadDirector } from '../../lib/game/crash/road/director';

/** Keep the ambulance and flying props away while one force is measured. */
export function emptyRoad(t: TestContext) {
  t.mock.method(RoadDirector.prototype, 'step', () => undefined);
  t.mock.getter(RoadDirector.prototype, 'chasing', () => false);
}

/** Everything ahead has been wrecked already, so no wall stops this flight. */
export function openSky(s: GameState) {
  s.toll = {
    from: s.time,
    x: s.x,
    at: s.time,
    blast: -1,
    dead: [],
    stops: Array.from({ length: 24 }, (_, slot) => ({
      slot,
      x: s.x - 9000,
      venue: 'lemonade' as const,
      sky: false,
      hit: { at: s.time, y: 0, vx: 0, vy: 0 },
    })),
  };
  return s;
}
