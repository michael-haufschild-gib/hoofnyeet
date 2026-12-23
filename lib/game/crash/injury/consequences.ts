import type { Cutaway } from './atlas';
import type { Rupture } from './coat';

// The cutting wheel and slicer part a hoof quickly. A blunt press
// pancakes it instead. The second guest belongs to the way the pony
// was injured, independently of the cast that opened the run.
const aftermath: Record<Cutaway, readonly [loss: number, guest: number]> = {
  cinder: [3, 2],
  grill: [3, 2],
  glaze: [4, 4],
  fringe: [2, 1],
  slice: [2, 5],
  dice: [2, 4],
  peel: [3, 5],
  flay: [2, 5],
  hole: [3, 3],
  staple: [4, 0],
  pleat: [Infinity, 1],
  stack: [Infinity, 4],
  gears: [2, 0],
  bulge: [4, 3],
  knot: [Infinity, 1],
  rasp: [3, 3],
  spin: [Infinity, 1],
  bite: [2, 4],
};

/** Carry damage between beats. Only a fresh hard impact can trigger a second guest at this solver second. */
export function aftermathOf(
  r: Rupture,
  id: Cutaway,
  now: number,
  hard: boolean,
) {
  const [loss, guest] = aftermath[id];
  const bites = Math.min(5, r.bites + 1);
  const hoof = r.hoof ?? (bites >= loss ? now : undefined);
  // Don't bury a severance under a second gag. A later collision
  // can force out a fresh passenger, who starts off already screaming.
  const again =
    hard &&
    bites >= 4 &&
    now >= 5.75 &&
    (hoof === undefined || now - hoof > 1.17);
  const kind = guest === r.kind ? (guest + 3) % 6 : guest;
  const escape = r.escape ?? (again ? { kind, at: now } : undefined);
  return { bites, hoof, escape };
}
