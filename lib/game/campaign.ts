import { CONTENT_VERSION, WORLDS, type WorldId } from './content';

/**
 * The two tour lengths a player can enter. `events` is the number of attempts
 * that must be cleared to win, `legs` the number of world choices along the
 * way (three events per leg), and `detail` the one-line summary the menu shows.
 */
export const CAMPAIGNS = {
  classic: {
    name: 'Classic Tour',
    events: 9,
    legs: 3,
    detail: '9 events · 3 bosses',
  },
  grand: {
    name: 'Grand Tour',
    events: 18,
    legs: 6,
    detail: '18 events · 6 bosses',
  },
} as const;

/** Save-stable key of a tour length, persisted in runs and share links. */
export type Campaign = keyof typeof CAMPAIGNS;

/** Narrows untrusted stored or URL-supplied data to a known tour length. */
export function isCampaign(value: unknown): value is Campaign {
  return value === 'classic' || value === 'grand';
}

/**
 * The slice of a run this module reads. `stage` counts cleared events from 0,
 * and `route` records the world played at each stage index.
 */
export interface CampaignState {
  campaign?: Campaign;
  contentVersion?: number;
  /** Bits 0–2 select the second pair per act, bits 3–5 the third.
   * No bit means the original pair. Never set both for one act. */
  pairs?: number;
  mode: string;
  stage: number;
  route: readonly WorldId[];
}

/** Resolves the tour length actually in force; only tour mode may run Grand. */
export function campaignOf(
  run: Pick<CampaignState, 'mode' | 'campaign'>,
): Campaign {
  return run.mode === 'tour' && run.campaign === 'grand' ? 'grand' : 'classic';
}

/**
 * Where the run currently stands: the zero-based `leg` and difficulty `act`,
 * the `eventInLeg` position 0-2, the total `events` needed to win, and whether
 * this event is a `boss`. Quick play is always a single non-boss event.
 */
export function campaignStep(
  run: Pick<CampaignState, 'mode' | 'campaign' | 'stage'>,
) {
  const campaign = campaignOf(run),
    leg = Math.floor(run.stage / 3);
  return {
    campaign,
    leg,
    act: campaign === 'grand' ? Math.floor(leg / 2) : leg,
    legs: CAMPAIGNS[campaign].legs,
    events: run.mode === 'quick' ? 1 : CAMPAIGNS[campaign].events,
    eventInLeg: run.stage % 3,
    boss: run.mode !== 'quick' && run.stage % 3 === 2,
  };
}
const DAILY_OPEN = Date.UTC(2026, 11, 16);
const rotations = [7, 0, 1, 6, 3, 4, 5, 2];
const THIRD = 8;

/** Calendar day zero starts the twelve-course schedule, in UTC. */
export function dailyIndex(date?: string) {
  if (!date) return -1;
  const n = Math.floor(
    (Date.parse(date + 'T00:00:00Z') - DAILY_OPEN) / 86400000,
  );
  return Number.isFinite(n) ? n : -1;
}

function circuitBit(circuit: number) {
  return circuit === 2 ? THIRD : circuit;
}

/** Deal all 27 routes once per cycle. Turn all three acts together,
 * with an extra turn every third day in act two and ninth in act three.
 * Each three-day block visits every pair, with no adjacent repeats. */
export function pairsForSeed(seed: number, revision = CONTENT_VERSION) {
  if (revision < 10) return seed & 7;
  const first = (seed + 2) % 3;
  const second = (first + Math.floor(seed / 3)) % 3;
  const third = (first + Math.floor(seed / 9)) % 3;
  return (
    circuitBit(first) | (circuitBit(second) << 1) | (circuitBit(third) << 2)
  );
}

/** Finish the published eight days before opening the third circuit on
 * 24 December UTC. Older revisions retain the eight-day rotation forever. */
export function dailyPairs(date?: string, revision = CONTENT_VERSION) {
  const day = dailyIndex(date);
  if (day < 0) return 0;
  if (revision < 10 || day < rotations.length)
    return rotations[day % rotations.length] ?? 0;
  return pairsForSeed(day - rotations.length, revision);
}

/** Validate the entire number before any bitwise coercion, including
 * conflicts in a future act that the player has yet to reach. */
export function validPairs(
  value: unknown,
  revision = CONTENT_VERSION,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= (revision < 10 ? 7 : 63) &&
    (value & (value >>> 3)) === 0
  );
}

/** Linked Quick outings must stay inside their original catalogue. */
export function quickWorlds(revision: number) {
  return revision < 10 ? WORLDS.slice(0, 12) : WORLDS;
}

function circuitAt(pairs: number, act: number) {
  if (pairs & (THIRD << act)) return 2;
  return (pairs >>> act) & 1;
}

function actPair(pairs: number | undefined, act: number) {
  if (act < 0 || act >= 3) return [];
  // Each circuit appends three consecutive pairs in act order.
  const start = circuitAt(pairs ?? 0, act) * 6 + act * 2;
  return WORLDS.slice(start, start + 2);
}

interface Briefing extends CampaignState {
  status: string;
  result: unknown;
  target?: number;
}

/** The first briefing in each unplayed personal act allows a new pairing.
 * Retries, Grand partners, Dailies and linked routes stay fixed. */
export function canSwitchPair(run: Briefing) {
  if (
    run.mode !== 'tour' ||
    run.status !== 'briefing' ||
    run.target !== undefined
  )
    return false;
  if (run.result !== null || run.route.length !== run.stage) return false;
  const { campaign, events } = campaignStep(run);
  return run.stage < events && run.stage % (campaign === 'grand' ? 6 : 3) === 0;
}

/** Every available pairing for this act, expressed as a complete route.
 * A choice keeps the two other acts and a shared seed untouched. */
export function pairChoices(run: Briefing) {
  const pairs = run.pairs ?? 0;
  if (!canSwitchPair(run) || !validPairs(pairs, run.contentVersion)) return [];
  const { act } = campaignStep(run);
  const others = pairs & ~((1 | THIRD) << act);
  const count = (run.contentVersion ?? CONTENT_VERSION) < 10 ? 2 : 3;
  return Array.from({ length: count }, (_, circuit) => {
    const mask = others | (circuitBit(circuit) << act);
    return { mask, worlds: actPair(mask, act) };
  });
}

/** Set the active briefing and its default course together. Omit zero so
 * switching back emits precisely the same setup as an original v7 tour. */
export function selectPairs(
  run: CampaignState & { world: WorldId },
  pairs: number,
) {
  if (!validPairs(pairs, run.contentVersion)) return;
  const first = actPair(pairs, campaignStep(run).act)[0];
  if (!first) return;
  if (pairs) run.pairs = pairs;
  else delete run.pairs;
  run.world = first.id;
}

/** Grand Tour visits the chosen world first, then its partner. The route already
 * records every attempt's world, so no second route or shuffle state is needed. */
export function campaignWorlds(run: CampaignState) {
  if (!validPairs(run.pairs ?? 0, run.contentVersion)) return [];
  const { campaign, leg, act } = campaignStep(run);
  const pair = actPair(run.pairs, act);
  if (campaign === 'classic') return pair;
  const chosen = run.route[leg * 3];
  if (chosen) return pair.filter((w) => w.id === chosen);
  if (leg % 2 === 1) {
    const first = run.route[(leg - 1) * 3];
    return pair.filter((w) => w.id !== first);
  }
  return pair;
}

/**
 * Every recorded world belongs to its act's pair. Grand also locks the
 * world across a leg and requires its partner on the following leg.
 */
export function validCampaignRoute(run: CampaignState) {
  if (!validPairs(run.pairs ?? 0, run.contentVersion)) return false;
  const { campaign } = campaignStep(run);
  return run.route.every((world, stage) => {
    const { act, leg } = campaignStep({ ...run, stage });
    if (!actPair(run.pairs, act).some((w) => w.id === world)) return false;
    if (campaign === 'classic') return true;
    if (world !== run.route[leg * 3]) return false;
    return leg % 2 === 0 || world !== run.route[(leg - 1) * 3];
  });
}

/** Difficulty tier a leg belongs to; Grand Tour spends two legs per act. */
function itineraryAct(campaign: Campaign, leg: number): number {
  return campaign === 'grand' ? Math.floor(leg / 2) : leg;
}

/**
 * World a leg will be played on, or undefined while it is still undecided.
 * A leg the player has already entered reports its recorded world. The second
 * half of a Grand Tour act is forced to the partner of the world played in the
 * first half, so it can be shown before the player arrives there.
 */
function itineraryWorld(
  run: CampaignState,
  campaign: Campaign,
  leg: number,
  act: number,
): WorldId | undefined {
  const chosen = run.route[leg * 3];
  if (chosen || campaign !== 'grand' || leg % 2 === 0) return chosen;
  const first = run.route[(leg - 1) * 3];
  return first
    ? actPair(run.pairs, act).find((w) => w.id !== first)?.id
    : chosen;
}

/** Where a leg sits relative to the leg being played, for the route display. */
function itineraryState(leg: number, current: number) {
  if (leg < current) return 'done';
  return leg === current ? 'current' : 'next';
}

/**
 * One entry per leg of the tour, in play order, for the route map: the leg
 * index, its act, the world it is or will be played on, and its progress
 * state. Read-only — it neither chooses worlds nor advances the run.
 */
export function campaignItinerary(run: CampaignState) {
  const current = campaignStep(run);
  return Array.from({ length: current.legs }, (_, leg) => {
    const act = itineraryAct(current.campaign, leg);
    return {
      leg,
      act,
      world: itineraryWorld(run, current.campaign, leg, act),
      state: itineraryState(leg, current.leg),
    };
  });
}
