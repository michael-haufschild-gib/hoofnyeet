import { campaignStep, type CampaignState } from '../campaign';
import { random } from '../content';
import type { ChallengeRule } from './challenge-rules';
import {
  availableRelics,
  SYNERGIES,
  relicById,
  synergyChanges,
  type Relic,
} from './relics';

interface Build {
  passives: readonly string[];
  ability: string;
  rules: ChallengeRule;
  offers?: readonly string[];
}

interface Draft
  extends Build, Pick<CampaignState, 'mode' | 'stage' | 'campaign'> {
  contentVersion?: number;
  seed: number;
  pool?: readonly string[];
  luckyUsed: boolean;
  rerolls: number;
  status: string;
  offers: readonly string[];
  rewardTaken: boolean;
}

const HAND = 3;

/** A typical first win affords a redraw. Save two or three payouts for
 * insurance or a second item. The salvage perk multiplies the whole award. */
export function salvageAward(version: number, havoc: number, boss: boolean) {
  if (version < 8) return 35 + havoc / 30;
  const bonus = Math.min(44, Math.floor(havoc / 125));
  return 20 + bonus + (boss ? 15 : 0);
}

// Use catalogue order even if two friends unlocked their relics in different
// orders. Never let a career unlock change a tour already in progress.
function stock(run: Draft, unlocked: readonly string[]) {
  const allowed = run.pool ?? unlocked;
  return availableRelics(run.contentVersion)
    .filter(
      (r) =>
        r.id !== run.ability &&
        !run.passives.includes(r.id) &&
        (run.mode === 'daily' || allowed.includes(r.id)),
    )
    .map((r) => r.id);
}

// Spending a slot to collect currency after the last shop is a dud. Wings
// still have one use on a one-flap run: they lighten a feather build.
function useful(run: Draft) {
  const lastShop = run.stage + 2 >= campaignStep(run).events;
  const clipped = run.rules === 'one-flap' && !run.passives.includes('feather');
  return (card: string) => {
    if (card === 'lucky') return !run.luckyUsed;
    if (card === 'wings') return !clipped;
    if (card === 'discount' || card === 'salvage') return !lastShop;
    return true;
  };
}

/** Everything a free pick or reroll could still offer this stage. */
export function eligibleRelics(run: Draft, unlocked: readonly string[]) {
  return stock(run, unlocked).filter(useful(run));
}

/** Show the remaining draw pile before a purchase, keeping its cards secret. */
export function rerollHint(run: Draft) {
  if (run.status !== 'pitstop' || run.rewardTaken) return '';
  const count = eligibleRelics(run, run.pool ?? []).length;
  if (count <= run.offers.length) return 'All cards shown';
  const left = count - run.rerolls * HAND - run.offers.length;
  if (left <= 0) return 'Deck repeats';
  return left === 1 ? '1 card left' : `${left} cards left`;
}

// One-flap removes every flap refund. The poultry pair retains its gravity
// multiplier. Keep both the dealer and the preview on those same terms.
function livePairs(rules: ChallengeRule, pairs = SYNERGIES) {
  if (rules !== 'one-flap') return pairs;
  return pairs
    .filter((pair) => pair.id !== 'organ-applause')
    .map((pair) =>
      pair.id === 'poultry'
        ? {
            ...pair,
            effect: '8% less gravity',
            description: 'Gravity drops another 8%. Still one flap.',
          }
        : pair,
    );
}

function comboChoices(run: Build, cards: string[]) {
  const equipped = [...run.passives, run.ability];
  const plans = livePairs(run.rules)
    .map((pair) => pair.items.filter((card) => !equipped.includes(card)))
    .filter((plan) => plan.every((card) => cards.includes(card)));
  const pairs = plans.filter((plan) => plan.length === 2);
  const immediate = cards.find((card) =>
    plans.some((plan) => plan.length === 1 && plan[0] === card),
  );
  return { pairs, immediate };
}

// The original first draw stays wild. The other slots can teach a pair from
// scratch or finish one for free. Paid pages prioritise instant combinations.
function nextHand(
  run: Build,
  cards: string[],
  rng: () => number,
  first: boolean,
) {
  const [wild] = cards;
  if (!wild) return cards;
  const { pairs, immediate } = comboChoices(run, cards);
  const plan =
    immediate && (!first || !pairs.length || rng() < 0.5)
      ? [immediate]
      : (pairs[Math.floor(rng() * pairs.length)] ?? []);
  const category = relicById(wild).category;
  const contrast = cards.find((card) => relicById(card).category !== category);
  const featured = [wild, ...cards.filter((card) => plan.includes(card))];
  if (contrast) featured.push(contrast);
  return [...new Set([...featured, ...cards])].slice(0, HAND);
}

function stageDeck(run: Draft, unlocked: readonly string[]) {
  const rng = random(run.seed + run.stage * 9137);
  let cards = stock(run, unlocked)
    .map((card) => ({ card, n: rng() }))
    .sort((a, b) => a.n - b.n)
    .map(({ card }) => card)
    .filter(useful(run));
  const deck: string[] = [];
  while (cards.length > HAND) {
    const hand = nextHand(run, cards, rng, deck.length === 0);
    deck.push(...hand);
    cards = cards.filter((card) => !hand.includes(card));
  }
  return [...deck, ...cards];
}

/**
 * Read three consecutive cards from a seeded deck. Each reroll moves three
 * places, wrapping through small pools. Put cards from the previous hand last
 * so even a migrated checkpoint with an old draw buys as many fresh cards as
 * possible. No seen list or extra random state needs to survive a reload.
 */
export function dealRelics(
  run: Draft,
  unlocked: readonly string[],
  previous: readonly string[] = [],
) {
  const deck = stageDeck(run, unlocked);
  if (deck.length <= HAND) return deck;
  const index = ((run.rerolls % deck.length) * HAND) % deck.length;
  const page = [...deck.slice(index), ...deck.slice(0, index)];
  const fresh = page.filter((card) => !previous.includes(card));
  return [...new Set([...fresh, ...page])].slice(0, HAND);
}

function rackPartners(run: Build, incoming: string, equipped: string[]) {
  if (equipped.includes(incoming)) return [];
  return livePairs(run.rules)
    .filter((pair) => pair.items.includes(incoming))
    .flatMap((pair) =>
      pair.items
        .filter(
          (card) =>
            card !== incoming &&
            !equipped.includes(card) &&
            run.offers?.includes(card),
        )
        .map((card) => ({ card, pair })),
    );
}

function swapOptions(run: Build, relic: Relic) {
  if (relic.category === 'active' || run.passives.length < 4) return [];
  return run.passives.includes(relic.id) ? [] : run.passives;
}

// The rack prints the gravity bonus in its own pair row. Swap details and
// equipped tooltips must also make sense without that row.
function offerText(run: Build, relic: Relic, swap?: string, warning?: string) {
  if (run.rules !== 'one-flap' || relic.id !== 'wings')
    return relic.description;
  if (warning) return warning;
  return swap || run.passives.includes('wings')
    ? '8% less gravity with Featherweight fraud. Still one flap.'
    : 'Still one flap. Technically poultry.';
}

/**
 * Preview a free pick, paid purchase or proposed swap. Partners are still
 * for sale on the same rack. They require a separate purchase and are never
 * counted in the gains. An active item always replaces the current ability.
 * Only a full rack offers a choice of passive slots to trade.
 */
export function pitOffer(run: Build, incoming: string, outgoing?: string) {
  const equipped = [...run.passives, run.ability];
  const relic = relicById(incoming);
  const replacements = swapOptions(run, relic);
  const swap =
    relic.category === 'active'
      ? run.ability
      : replacements.find((id) => id === outgoing);
  const changes = synergyChanges(equipped, incoming, swap);
  const after = [...equipped.filter((card) => card !== swap), incoming];
  const clipped = run.rules === 'one-flap';
  const stranded =
    clipped &&
    (incoming === 'wings' || swap === 'feather') &&
    after.includes('wings') &&
    !after.includes('feather');
  const warning = stranded
    ? 'Without Featherweight fraud, wings do nothing.'
    : undefined;
  return {
    description: offerText(run, relic, swap, warning),
    gained: livePairs(run.rules, changes.gained),
    lost: livePairs(run.rules, changes.lost),
    replacements,
    partners: rackPartners(run, incoming, equipped),
    warning,
  };
}
