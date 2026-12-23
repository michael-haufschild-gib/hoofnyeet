import type { Cutaway } from './atlas';
import type { LooseSlice, Rupture } from './coat';

// Indices follow the cut's rows, from tail to neck. Only release pieces
// from cuts that can't turn into another cut. Peeling off a whole steak
// from a two-piece drawing would leave almost nothing between the legs.
const edges: Partial<Record<Cutaway, readonly [number, number]>> = {
  cinder: [0, 2],
  fringe: [1, 5],
  dice: [3, 5],
  flay: [0, 2],
  hole: [2, 3],
  stack: [0, 2],
  spin: [1, 2],
  knot: [0, 3],
};

type Handoff = Omit<LooseSlice, 'id' | 'slot' | 'at'>;

function busy(r: Rupture, at: number) {
  return at - (r.hoof ?? -2) < 1 || at - (r.escape?.at ?? -2) < 1.1;
}

/** A hard hit tears off the near edge, inheriting both linear speed
 * and the tangential velocity of the tumbling skin. Keep a clean
 * beat between this gesture, the departing hoof and any guest. */
export function launchSlice(r: Rupture, body: Handoff): LooseSlice | undefined {
  const { cut, jolt, bites, severed } = r;
  const both = cut && edges[cut.id];
  if (!cut || !jolt || !both || severed !== undefined) return;
  const { at, nx, ny, power } = jolt;
  if (bites < 3 || power < 10 || at - cut.at < 1.38) return;
  if (busy(r, at)) return;
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const side = nx * c + ny * s < 0 ? -1 : 1;
  const kick = Math.min(360, 123 + power * 7);
  const whip = side * 140 * Math.tanh(body.spin / 6);
  return {
    ...body,
    id: cut.id,
    slot: both[side > 0 ? 1 : 0],
    at,
    vx: 0.87 * body.vx - nx * kick - s * whip + side * c * 86,
    vy: Math.min(-254, 0.64 * body.vy - ny * kick + c * whip - 253),
    spin: 0.6 * body.spin - side * (7 + kick * 0.021),
  };
}
