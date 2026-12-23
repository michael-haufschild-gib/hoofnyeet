import type { GameEvent } from '../../lib/game/game-state';
import type { strafe } from '../../lib/game/mayhem/toll';

/** What the toll reads and writes of a round. */
export type Flight = Parameters<typeof strafe>[0] & { events: GameEvent[] };

/** Six seconds along the roofs, with everything that was reported and when. */
export function rooftops(
  hz: number,
  tick: (s: Flight) => void,
  contentVersion = 11,
) {
  const events: (GameEvent & { at: number })[] = [];
  const s: Flight = {
    seed: 719,
    round: 3,
    x: 1120,
    y: -120,
    vx: 1500,
    vy: 0,
    time: 0,
    hitStop: 0,
    mod: { gravity: 1 },
    events: [],
    reactive: true,
    contentVersion,
  };
  for (let i = 0; i < 6 * hz; i++) {
    s.time = i / hz;
    s.x = 1120 + 1500 * s.time;
    s.hitStop = 0;
    tick(s);
    events.push(...s.events.splice(0).map((e) => ({ ...e, at: s.time })));
  }
  return { s, events };
}
