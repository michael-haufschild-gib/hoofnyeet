import { RELICS, SYNERGIES, WORLDS, random, type WorldId } from '../content';

type Deal = { world: WorldId; ability: string; passives: string[] };
const destinations = WORLDS.map((w) => w.id);
const powers = RELICS.filter((r) => r.ability).map((r) => r.id);
// Cash, shop coupons and insurance don't do anything on a one-shot outing.
/** Only inventory with an effect on a standalone attempt. */
export const FREE_PERKS = RELICS.filter(
  (r) => !r.ability && !['discount', 'salvage', 'lucky'].includes(r.id),
);

/** Decode a borrowed kit without consulting or changing the player's purchases. */
export function quickKit(ids: string[]) {
  const ability = ids[ids.length - 1];
  if (ids.length > 4 || !ability || !powers.includes(ability)) return null;
  const passives = ids.slice(0, -1);
  if (new Set(passives).size !== passives.length) return null;
  if (!passives.every((id) => FREE_PERKS.some((r) => r.id === id))) return null;
  return { passives, ability };
}

function pick<T>(values: readonly T[], rng: () => number): T {
  const value = values[Math.floor(rng() * values.length)];
  if (value === undefined) throw new Error('Missing Quick Play options');
  return value;
}

class Rotation<T> {
  private readonly used = new Set<T>();
  private last?: T;
  private readonly pool: readonly T[];
  constructor(pool: readonly T[]) {
    this.pool = pool;
  }

  draw(rng: () => number) {
    const choices = this.pool.filter((v) => !this.used.has(v));
    return pick(
      choices.length ? choices : this.pool.filter((v) => v !== this.last),
      rng,
    );
  }

  resume(history: unknown) {
    if (!Array.isArray(history) || history.length > this.pool.length) return;
    this.used.clear();
    this.last = undefined;
    for (const id of history) {
      const entry = this.pool.find((item) => item === id);
      if (entry !== undefined) this.played(entry);
    }
  }

  dealt() {
    return [...this.used];
  }

  played(value: T) {
    if (value === this.last) return;
    if (this.used.size === this.pool.length) this.used.clear();
    this.used.delete(value);
    this.used.add(value);
    this.last = value;
  }
}

// Give the player a trick to discover on both sides of the landing. Starting
// from a matched pair keeps the bonus real, even when just one power is left.
function bonuses(ability: string, old: readonly string[], rng: () => number) {
  const options = FREE_PERKS.filter((r) => !old.includes(r.id));
  const pairs = SYNERGIES.filter((s) =>
    s.items.every((id) => id === ability || options.some((r) => r.id === id)),
  );
  const linked = pairs.filter((s) => s.items.includes(ability));
  const pair = pick(linked.length && rng() < 0.5 ? linked : pairs, rng);
  const hand = options.filter((r) => pair.items.includes(r.id));
  while (hand.length < 3) {
    const air = hand.some((r) => r.category === 'flight');
    const ground = hand.some((r) => r.category !== 'flight');
    const eligible = options.filter(
      (r) => !hand.includes(r) && (r.category === 'flight' ? ground : air),
    );
    hand.push(pick(eligible, rng));
  }
  return hand.map((r) => r.id);
}

type Memory = Pick<Storage, 'getItem' | 'setItem'>;
const HISTORY = 'hoof-and-yeet:quick-history-v1';

/** Only successfully loaded games spend a place in line. A tiny independent
 * cursor survives a reload without touching checkpoints or shared links. */
export class QuickDeck {
  private readonly worlds = new Rotation(destinations);
  private readonly active = new Rotation(powers);
  private last: string[] = [];
  private shelf?: Memory;
  private saved?: string;

  remember(storage?: Memory) {
    this.shelf = storage;
    this.saved = undefined;
    this.sync();
  }

  private sync() {
    try {
      const text = this.shelf?.getItem(HISTORY);
      if (!text || text === this.saved || text.length > 2048) return;
      const data: unknown = JSON.parse(text);
      if (!Array.isArray(data) || data.length !== 3) return;
      this.worlds.resume(data[0]);
      this.active.resume(data[1]);
      const perks: unknown = data[2];
      if (Array.isArray(perks))
        this.last = FREE_PERKS.filter((p) => perks.includes(p.id))
          .slice(0, 3)
          .map((p) => p.id);
      this.saved = text;
    } catch {
      // A corrupt value cannot restore a stale cursor. Repair it on the next successful launch.
      this.saved = undefined;
    }
  }

  private write() {
    if (!this.shelf) return;
    const text = JSON.stringify([
      this.worlds.dealt(),
      this.active.dealt(),
      this.last,
    ]);
    try {
      if (this.saved !== text) this.shelf.setItem(HISTORY, text);
      this.saved = text;
    } catch {
      this.shelf = undefined;
    }
  }

  /** Build an outing without consuming the draw, so retry and Back stay safe. */
  draw(seed: number): Deal {
    this.sync();
    const rng = random(seed ^ 0xa13c714f);
    const world = this.worlds.draw(rng);
    const ability = this.active.draw(rng);
    return { world, ability, passives: bonuses(ability, this.last, rng) };
  }
  /** Reserve a full countdown for a fresh deal. Repeats keep the quick start. */
  isNew(deal: Deal) {
    return deal.passives.some((id) => !this.last.includes(id));
  }
  /** Record manual picks and shared stages too. A rematch leaves both bags intact. */
  played(deal: Deal) {
    this.sync();
    this.worlds.played(deal.world);
    this.active.played(deal.ability);
    this.last = [...deal.passives];
    this.write();
  }
}
