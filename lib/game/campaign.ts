import { isKitWorld } from './catalogue/kits';
import { WORLDS, type WorldId } from './content';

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
  /** One bit per act chooses the second pair. Absent on original v7 runs. */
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

/** Calendar day zero starts the twelve-course schedule, in UTC. */
export function dailyIndex(date?: string) {
  if (!date) return -1;
  const n = Math.floor(
    (Date.parse(date + 'T00:00:00Z') - DAILY_OPEN) / 86400000,
  );
  return Number.isFinite(n) ? n : -1;
}

/** Two consecutive days in each block cover all twelve destinations.
 * Published v7 dates through 15 December keep their exact original route. */
export function dailyPairs(date?: string) {
  const day = dailyIndex(date);
  return day < 0 ? 0 : (rotations[day % rotations.length] ?? 0);
}

/** Only three bits are available. Validate before any bitwise coercion. */
export function validPairs(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 7
  );
}

function actPair(pairs: number | undefined, act: number) {
  const alternate = Boolean((pairs ?? 0) & (1 << act));
  return WORLDS.filter((w) => w.act === act && isKitWorld(w.id) === alternate);
}

/** The first briefing in each unplayed personal act allows a new pairing.
 * Retries, Grand partners, Dailies and linked routes stay fixed. */
export function canSwitchPair(
  run: CampaignState & {
    status: string;
    result: unknown;
    target?: number;
  },
) {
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

/** Set the active briefing and its default course together. Omit zero so
 * switching back emits precisely the same setup as an original v7 tour. */
export function selectPairs(
  run: CampaignState & { world: WorldId },
  pairs: number,
) {
  if (!validPairs(pairs)) return;
  const first = actPair(pairs, campaignStep(run).act)[0];
  if (!first) return;
  if (pairs) run.pairs = pairs;
  else delete run.pairs;
  run.world = first.id;
}

/** Grand Tour visits the chosen world first, then its partner. The route already
 * records every attempt's world, so no second route or shuffle state is needed. */
export function campaignWorlds(run: CampaignState) {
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
 * True when every recorded world belongs to the act its stage falls in, stays
 * constant across the three events of a leg, and — on Grand Tour — differs
 * from the world played in the paired leg before it. Rejects tampered saves.
 */
export function validCampaignRoute(run: CampaignState) {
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
