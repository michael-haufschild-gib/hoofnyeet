import { deliveryAt } from './delivery';
import { dailyIndex } from '../campaign';
// Five rotations. The three former permanent guests get separate nights.
// The other four performers in each line have different starting places.
const openings = ['inspector', 'saucer', 'bubbles', 'solar', 'cinema'] as const;
const flights = ['witness', 'shoal', 'rally', 'vortex', 'cannon'] as const;
const endings = [
  'opera',
  'surgery',
  'carriage',
  'invasion',
  'billiards',
] as const;

function part<T>(cast: readonly T[], position: number, offset: number): T {
  const night = position % 5;
  // After five shows a new understudy follows the headliner.
  const index = night === 0 ? 0 : 1 + ((night - 1 + offset) % 4);
  const name = cast[index];
  if (!name) throw new Error('Missing cast member');
  return name;
}

/** Deterministic cast for a shared seed and a zero-based attempt number.
 * Replays carry the chosen bill in each pose. A missed jump still gets
 * different acts on the following attempt. */
export function casting(seed: number, attempt: number) {
  return castAt(
    [seed % 5, (seed >>> 4) & 3, (seed >>> 9) & 3, (seed >>> 14) & 3],
    attempt,
  );
}

type Order = readonly [number, number, number, number];
function castAt([start, open, air, end]: Order, attempt: number) {
  const night = start + attempt;
  const week = Math.floor(attempt / 5);
  return {
    opening: part(openings, night, open + week),
    apex: part(flights, night + 2, air + week),
    finale: part(endings, night + 4, end + week),
  };
}

// Starting night and three understudy offsets. The cycle gives the nine
// scheduled events 72 distinct trios. No slot repeats across the midnight
// boundary or on the same attempt tomorrow, including through the wrap.
const bookings: readonly Order[] = [
  [4, 3, 2, 2],
  [3, 1, 2, 0],
  [4, 2, 0, 2],
  [0, 2, 2, 3],
  [1, 3, 0, 1],
  [2, 1, 0, 3],
  [1, 0, 2, 1],
  [0, 0, 0, 0],
];

/** The content version belongs to the invitation. Earlier links and checkpoints
 * keep their seeded acts, including an old tab sharing after the cutover. */
export function eventCast(run: {
  seed: number;
  attempt: number;
  contentVersion: number;
  dailyDate?: string;
  mode: string;
}) {
  if (run.mode === 'daily' && run.contentVersion >= 8) {
    const day = dailyIndex(run.dailyDate);
    const order = day < 0 ? undefined : bookings[day % bookings.length];
    if (order) return castAt(order, run.attempt);
  }
  return casting(run.seed, run.attempt);
}

/** Recorded selection of the three independent parts of a single run. */
export type Playbill = ReturnType<typeof casting>;

function overlap(a: Playbill, b: Playbill) {
  return a.opening === b.opening || a.apex === b.apex || a.finale === b.finale;
}

/** A short local history keeps guest stars out of consecutive Quick games.
 * Change only the starting seed, so the share link needs no private history. */
export class Repertoire {
  private readonly recent: Playbill[] = [];
  /** Prefer an entirely unseen cast. Never change a friend's invitation. */
  pick(seed: number) {
    const due = this.recent.length === 1 || this.recent.length >= 3;
    const wantsBlast =
      due && !this.recent.slice(0, 3).some((bill) => deliveryAt(bill));

    let best = -1,
      choice = seed;
    for (let i = 0; i < 256; i++) {
      const trial = (seed + Math.imul(i, 0x9e3779b9)) >>> 0;
      const bill = casting(trial, 0);
      const rank = this.rank(bill, wantsBlast);
      if (rank === 11) return trial;
      if (rank > best) {
        choice = trial;
        best = rank;
      }
    }
    return choice;
  }
  private rank(bill: Playbill, wantsBlast: boolean) {
    const distance = this.recent.findIndex((b) => overlap(b, bill));
    const gap = distance < 0 ? 5 : distance;
    const delivers = !wantsBlast || deliveryAt(bill) !== undefined;
    // Preserve two full nights between guests even when the blast is due.
    return gap + (gap >= 2 && delivers ? 6 : 0);
  }
  /** Keep decisions across Home and level picks, discard cancelled loads. */
  played(bill: Playbill) {
    this.recent.unshift(bill);
    if (this.recent.length > 4) this.recent.pop();
  }
}
