/**
 * The relic catalogue: the fixed table of collectable items, the pairs that
 * combine into named synergies, and the sprite each relic paints with.
 *
 * The data is static and version-stamped by `CONTENT_VERSION` in `./content`,
 * which re-exports everything here so existing importers keep one entry point.
 * Index order is part of the save and share-link format: a challenge URL
 * encodes a relic pool as positions in `RELICS`, so entries may be appended
 * but never reordered or removed without a content-version bump.
 */

import { EXTRA_RELICS, EXTRA_PAIRS } from '../equipment/catalogue';

import { ORIGINAL_RELICS } from '../equipment/originals';

const shelf = [...ORIGINAL_RELICS, ...EXTRA_RELICS] as const;
type Signature = Extract<
  (typeof shelf)[number],
  readonly [string, string, string, string, 'active', string]
>;
/** Identifier of the signature move each run carries. */
export type Ability = Signature[5];

/**
 * One collectable item. `id` is the save-stable key, `icon` is a single
 * display glyph, and `category` decides where the item lands when taken:
 * `active` replaces the run's ability, everything else joins the passives.
 * `ability` is present only on `active` relics.
 */
export interface Relic {
  id: string;
  name: string;
  icon: string;
  description: string;
  category: 'flight' | 'impact' | 'world' | 'body' | 'active';
  ability?: Ability;
}

/**
 * Every relic in the game, in the order the share-link pool format encodes.
 *
 * Authored as tuples of `[id, name, icon, description, category, ability]`
 * because the flat rows stay readable at this length; the map inflates them
 * into the `Relic` shape callers see.
 */
export const RELICS: Relic[] = shelf.map((row) => {
  const [id, name, icon, description, category] = row;
  return {
    id,
    name,
    icon,
    description,
    category,
    ability: row[4] === 'active' ? row[5] : undefined,
  };
});

const original = RELICS.slice(0, ORIGINAL_RELICS.length);

/** Invitations before the expanded shop use the first 30 entries in save order. */
export function availableRelics(version?: number) {
  return version === 7 || version === 8 ? original : RELICS;
}

/** Looks a relic up by `id`, asserting the id came from this catalogue. */
export const relicById = (id: string) => RELICS.find((r) => r.id === id)!;

/**
 * Named pairs that reward carrying two specific relics at once. `items` lists
 * the relic ids required; `effect` is the short HUD label and `description`
 * the longer briefing line. Owning both members applies the bonus implicitly,
 * so nothing here is spent, equipped or otherwise consumed.
 */
export const SYNERGIES = [
  {
    id: 'meteor',
    name: 'The Meat-eor',
    effect: 'Stronger launch',
    items: ['rocket', 'heavy'],
    description: 'Extra launch speed. Catastrophic arrival.',
  },
  {
    id: 'beanstorm',
    name: 'Category Five Flatulence',
    effect: 'Stronger fart boosts',
    items: ['beans', 'tailwind'],
    description: 'Flaps propel the entire weather system.',
  },
  {
    id: 'poultry',
    name: 'Legally a Chicken',
    effect: '+1 flap · slower falling',
    items: ['wings', 'feather'],
    description: 'An extra flap and slower falling.',
  },
  {
    id: 'arcade',
    name: 'Four-legged Pinball',
    effect: 'Stronger rebounds',
    items: ['rubber', 'pinball'],
    description: 'Each bounce gives your wreck an extra shove.',
  },
  {
    id: 'junk',
    name: 'Scrap Metal Supernova',
    effect: 'Larger black-hole pull',
    items: ['magnet', 'blackhole'],
    description: 'Your black hole has a much larger appetite.',
  },
  {
    id: 'haunted',
    name: 'Possession Is Nine Tenths',
    effect: 'Stronger possessed props',
    items: ['ghostly', 'ghost'],
    description: 'Possessed props receive a violent second wind.',
  },
  {
    id: 'recital',
    name: 'Explosive Classical Music',
    effect: 'Exploding pianos',
    items: ['piano', 'confetti'],
    description: 'The complimentary piano also explodes.',
  },
  {
    id: 'party',
    name: 'Surprise Funeral',
    effect: 'Bigger dynamite blast',
    items: ['loose', 'dynamite'],
    description: 'A spectacularly distributed family reunion.',
  },
  {
    id: 'gas-spring',
    name: 'Internal Combustion',
    effect: 'Stronger spring rebound',
    items: ['beans', 'spring'],
    description: 'Stored gas launches your spring rebound farther forward.',
  },
  {
    id: 'retina-zap',
    name: 'Shock & Eyeballs',
    effect: 'Eye + metal → forward boost',
    items: ['eyes', 'magnet'],
    description:
      'An eyeball hitting metal discharges a forward boost. Once per crash.',
  },
  {
    id: 'haunted-encore',
    name: 'Dead Man’s Encore',
    effect: 'Piano hit → speed burst',
    items: ['piano', 'ghostly'],
    description:
      'A piano hitting your remains gives you one extra push per crash.',
  },
  {
    id: 'organ-applause',
    name: 'Organ Ovation',
    effect: '3 different tricks → +1 flap',
    items: ['acrobat', 'confetti'],
    description: 'Complete three different air tricks to earn one extra flap.',
  },
  ...EXTRA_PAIRS,
];

/** Every synergy whose required relics are all present in `items`. */
export function synergies(items: readonly string[]) {
  return SYNERGIES.filter((s) => s.items.every((id) => items.includes(id)));
}

/** Presentation only: compare a proposed swap without spending or equipping. */
export function synergyChanges(
  items: readonly string[],
  incoming: string,
  outgoing?: string,
) {
  const before = synergies(items);
  const after = synergies([...items.filter((id) => id !== outgoing), incoming]);
  return {
    gained: after.filter((pair) => !before.includes(pair)),
    lost: before.filter((pair) => !after.includes(pair)),
  };
}

/** Small, independent stickers for the gear currently on screen. Stale saves
 * and unknown keys fall back to the helmet. No need to fetch a whole atlas. */
export function relicArt(id: string) {
  const relic = relicById(id);
  return '/arcade/gear/' + (relic?.id ?? 'helmet') + '.webp';
}
