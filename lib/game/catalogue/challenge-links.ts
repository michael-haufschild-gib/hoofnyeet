import {
  campaignOf,
  dailyPairs,
  quickWorlds,
  isCampaign,
  validPairs,
  type Campaign,
} from '../campaign';
import {
  CONTENT_VERSION,
  playableVersion,
  availableRelics,
  RELICS,
  dailySeed,
  type WorldId,
} from '../content';
import { quickKit } from './quick-play';
import { isChallengeRule } from './challenge-rules';

// A repeated gameplay key makes the challenge ambiguous. Ignore unrelated
// query fields added by messaging apps when the link is shared.
const FIELDS = [
  'v',
  'seed',
  'mode',
  'campaign',
  'rules',
  'assist',
  'date',
  'pool',
  'world',
  'deal',
  'pairs',
  'target',
];

/**
 * Narrows a UTC day to a real YYYY-MM-DD date that generates this seed.
 * Used by both the link reader and saved daily record validation.
 */
export function validDailyDate(
  date: unknown,
  seed: number,
  revision = CONTENT_VERSION,
): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date &&
    dailySeed(parsed, revision) === seed
  );
}

/** A shared score is a whole number of points from zero through one billion. */
export function validChallengeTarget(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 1e9
  );
}

/** Accept only the decimal form the game emits, including zero. */
function unsigned(text: string | null) {
  return text !== null && /^(0|[1-9]\d{0,9})$/.test(text) ? Number(text) : NaN;
}

function challengeNumbers(p: URLSearchParams) {
  const contentVersion = unsigned(p.get('v'));
  const seed = unsigned(p.get('seed')),
    target = unsigned(p.get('target') ?? '0');
  if (
    !playableVersion(contentVersion) ||
    !Number.isSafeInteger(seed) ||
    seed > 0xffffffff ||
    !validChallengeTarget(target)
  )
    return null;
  return { seed, target, contentVersion };
}

function tourConditions(p: URLSearchParams, mode: string) {
  const campaign = p.get('campaign') ?? 'classic';
  const rules = p.get('rules') ?? 'standard';
  if (!isCampaign(campaign) || !isChallengeRule(rules)) return null;
  if (mode !== 'tour' && (campaign !== 'classic' || rules !== 'standard'))
    return null;
  return { campaign, rules };
}

function challengeSetup(p: URLSearchParams) {
  const mode = p.get('mode') ?? 'daily';
  const assist = p.get('assist') ?? '0';
  if (mode !== 'daily' && mode !== 'tour' && mode !== 'quick') return null;
  if (assist !== '0' && assist !== '1') return null;
  const conditions = tourConditions(p, mode);
  if (!conditions) return null;
  return { mode, ...conditions, assisted: assist === '1' } as const;
}

/** Older Quick links always opened on the Farm. Only Quick fixes a world. */
function challengeWorld(
  p: URLSearchParams,
  mode: string,
  revision: number,
): { world?: WorldId } | null {
  const world = p.get('world');
  if (mode !== 'quick') return world === null ? {} : null;
  const match = quickWorlds(revision).find((w) => w.id === (world ?? 'farm'));
  return match ? { world: match.id } : null;
}

/** Pools and borrowed kits share the same distinct catalogue indices. */
function catalogueIds(value: string, revision: number) {
  const entries = availableRelics(revision);
  const indices = value.split('.', entries.length + 1).map(unsigned);
  if (
    indices.length > entries.length ||
    new Set(indices).size !== indices.length
  )
    return null;
  const ids: string[] = [];
  for (const index of indices) {
    const relic = entries[index];
    if (!Number.isInteger(index) || !relic) return null;
    ids.push(relic.id);
  }
  return ids;
}

/** Only Tour links carry a draw pool. */
function challengePool(p: URLSearchParams, mode: string, revision: number) {
  const pool = p.get('pool');
  if (mode !== 'tour')
    return pool === null ? availableRelics(revision).map((r) => r.id) : null;
  const ids = pool && catalogueIds(pool, revision);
  return ids && ids.length >= 5 ? ids : null;
}

function challengeDeal(
  p: URLSearchParams,
  mode: string,
  revision: number,
): { deal?: NonNullable<ReturnType<typeof quickKit>> } | null {
  const extras = p.get('deal');
  if (extras === null) return {};
  if (mode !== 'quick') return null;
  const ids = catalogueIds(extras, revision);
  const deal = ids && quickKit(ids);
  return deal ? { deal } : null;
}

function linkedPairs(
  p: URLSearchParams,
  mode: string,
  date: string | null,
  version: number,
) {
  // A v7 tab can publish an original six-course link past the cutover.
  // A v8+ Daily always identifies the exact published route.
  const expected =
    mode === 'daily' ? dailyPairs(date ?? undefined, version) : 0;
  if (!p.has('pairs')) return version === 7 || !expected ? 0 : null;
  const pairs = unsigned(p.get('pairs'));
  if (!validPairs(pairs, version) || pairs === 0 || mode === 'quick')
    return null;
  return mode === 'tour' || pairs === expected ? pairs : null;
}

/**
 * Decodes a shared setup from a query string. Unsupported revisions, duplicate
 * identities and invalid fields reject the whole link. The target defaults to
 * zero for scoreless links so the player cannot edit a friend's tour length.
 */
export function parseChallenge(search: string) {
  const p = new URLSearchParams(search);
  if (FIELDS.some((name) => p.getAll(name).length > 1)) return null;
  const numbers = challengeNumbers(p);
  const setup = challengeSetup(p);
  if (!numbers || !setup) return null;
  const date = p.get('date');
  if (
    date !== null &&
    (setup.mode !== 'daily' ||
      !validDailyDate(date, numbers.seed, numbers.contentVersion))
  )
    return null;
  const pool = challengePool(p, setup.mode, numbers.contentVersion);
  const world = challengeWorld(p, setup.mode, numbers.contentVersion);
  const hand = challengeDeal(p, setup.mode, numbers.contentVersion);
  const pairs = linkedPairs(p, setup.mode, date, numbers.contentVersion);
  if (!pool || !world || !hand || pairs === null) return null;
  return {
    ...numbers,
    ...setup,
    ...world,
    ...hand,
    date: date ?? undefined,
    pool,
    ...(pairs ? { pairs } : {}),
  };
}

interface ChallengeSource {
  mode: string;
  campaign: Campaign;
  contentVersion: number;
  seed: number;
  score: number;
  assisted: boolean;
  rules: string;
  pairs?: number;
  world: WorldId;
  passives: string[];
  ability: string;
  pool: string[];
  dailyDate?: string;
}

function encodeRelics(ids: string[]) {
  return ids.map((id) => RELICS.findIndex((r) => r.id === id)).join('.');
}

function courseParams(u: URL, run: ChallengeSource) {
  if (run.mode === 'quick') {
    u.searchParams.set('world', run.world);
    if (run.passives.length || run.ability !== 'spring')
      u.searchParams.set('deal', encodeRelics([...run.passives, run.ability]));
    return;
  }
  if (run.pairs) u.searchParams.set('pairs', String(run.pairs));
  if (
    run.mode === 'daily' &&
    validDailyDate(run.dailyDate, run.seed, run.contentVersion)
  )
    u.searchParams.set('date', run.dailyDate);
  if (run.mode === 'tour') u.searchParams.set('pool', encodeRelics(run.pool));
}

/**
 * Recreates this run's setup for a friend, keeping the path on `origin` and
 * replacing its query and fragment. The score to beat is the sender's score.
 */
export function challengeUrl(run: ChallengeSource, origin: string) {
  const u = new URL(origin);
  u.search = '';
  u.hash = '';
  u.searchParams.set('v', String(run.contentVersion));
  u.searchParams.set('mode', run.mode);
  if (campaignOf(run) === 'grand') u.searchParams.set('campaign', 'grand');
  if (run.rules !== 'standard') u.searchParams.set('rules', run.rules);
  courseParams(u, run);
  u.searchParams.set('seed', String(run.seed));
  u.searchParams.set('assist', run.assisted ? '1' : '0');
  u.searchParams.set('target', String(run.score));
  return u.href;
}
