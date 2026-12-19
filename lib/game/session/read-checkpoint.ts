import { validLessonCount } from '../catalogue/crowd-goals';
import { isRecord, finiteValue } from '../data/records';
import {
  campaignStep,
  campaignWorlds,
  dailyPairs,
  validPairs,
  validCampaignRoute,
  isCampaign,
} from '../campaign';
import {
  isChallengeRule,
  insuranceCapacity,
} from '../catalogue/challenge-rules';
import {
  CONTENT_VERSION,
  RELICS,
  WORLDS,
  availableRelics,
  playableVersion,
  type WorldId,
} from '../content';
import {
  restorePitStop,
  validChallengeTarget,
  validDailyDate,
  type RunResult,
  type RunState,
} from '../run';

type Row = Record<string, unknown>;
function tally(value: unknown): value is number {
  return finiteValue(value) && value >= 0;
}

function count(value: unknown): value is number {
  return tally(value) && Number.isSafeInteger(value);
}

/** Saves from the first revision of the tour had no content stamp. */
function supported(value: unknown) {
  return (
    value === undefined ||
    (count(value) && value >= 2 && value <= CONTENT_VERSION)
  );
}

function validResult(value: unknown): value is RunResult {
  return (
    isRecord(value) &&
    tally(value.distance) &&
    tally(value.style) &&
    tally(value.havoc) &&
    tally(value.bossHits) &&
    (value.skill === undefined || validLessonCount(value.skill)) &&
    (value.badges === undefined ||
      (count(value.badges) && value.badges <= 3)) &&
    typeof value.failed === 'boolean' &&
    typeof value.disaster === 'string'
  );
}

function restoredStatus(value: unknown, stage: number, events: number) {
  if (stage >= events) return null;
  if (value === 'pitstop') return stage + 1 < events ? 'pitstop' : null;
  if (value === 'playing' || value === 'briefing') return 'briefing';
  return null;
}

function validCampaign(
  value: unknown,
  mode: 'daily' | 'tour',
): value is RunState['campaign'] {
  return isCampaign(value) && (mode === 'tour' || value !== 'grand');
}

function validCircuit(row: Row, pairs: unknown, seed: number): pairs is number {
  if (!playableVersion(row.contentVersion)) return pairs === 0;
  if (!validPairs(pairs, row.contentVersion)) return false;
  if (row.mode !== 'daily') return true;
  if (row.contentVersion === 7 && row.pairs === undefined) return true;
  const date = validDailyDate(row.dailyDate, seed, row.contentVersion)
    ? row.dailyDate
    : undefined;
  return pairs === dailyPairs(date, row.contentVersion);
}

function identity(row: Row) {
  if (row.version !== 2 || !supported(row.contentVersion)) return null;
  if (!count(row.seed) || row.seed > 0xffffffff || !count(row.stage))
    return null;
  const { mode, seed, stage, campaign = 'classic' } = row;
  if (mode !== 'daily' && mode !== 'tour') return null;
  if (!validCampaign(campaign, mode)) return null;
  const { events } = campaignStep({ mode, campaign, stage });
  const status = restoredStatus(row.status, stage, events);
  if (!status) return null;
  const { pairs = 0 } = row;
  if (!validCircuit(row, pairs, seed)) return null;
  return {
    mode,
    seed,
    stage,
    campaign,
    status,
    ...(pairs ? { pairs } : {}),
  } as const;
}

function worldId(value: unknown): value is WorldId {
  return WORLDS.some((w) => w.id === value);
}

function progress(row: Row, key: NonNullable<ReturnType<typeof identity>>) {
  const { world, route, history, result } = row;
  if (!worldId(world) || !Array.isArray(route) || !route.every(worldId))
    return null;
  if (route.length < key.stage || route.length > key.stage + 1) return null;
  const course = { ...key, route };
  if (
    !validCampaignRoute(course) ||
    !campaignWorlds(course).some((w) => w.id === world)
  )
    return null;
  if (
    !Array.isArray(history) ||
    !history.every(validResult) ||
    history.length !== key.stage + Number(key.status === 'pitstop')
  )
    return null;
  if (result !== null && !validResult(result)) return null;
  return { world, route, history, result };
}

function ownsRelic(value: unknown): value is string {
  return RELICS.some((r) => r.id === value);
}

function isPassive(value: unknown) {
  return RELICS.some((r) => r.id === value && r.category !== 'active');
}

function list(value: unknown, maximum: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maximum &&
    new Set(value).size === value.length &&
    value.every(ownsRelic)
  );
}

function shelf(row: Row) {
  return availableRelics(
    playableVersion(row.contentVersion) ? row.contentVersion : undefined,
  );
}

function loadout(row: Row) {
  const { passives, ability, offers, insurance, salvage } = row;
  if (!list(passives, 4) || !passives.every(isPassive) || !list(offers, 3))
    return null;
  if (!ownsRelic(ability) || isPassive(ability)) return null;
  const entries = shelf(row);
  if (
    ![ability, ...passives, ...offers].every((id) =>
      entries.some((r) => r.id === id),
    )
  )
    return null;
  if (!count(insurance) || insurance < 1 || insurance > 3 || !tally(salvage))
    return null;
  const rules =
    row.mode === 'tour' && isChallengeRule(row.rules) ? row.rules : 'standard';
  return {
    passives,
    ability,
    offers,
    salvage,
    rules,
    insurance: Math.min(insurance, insuranceCapacity(rules)),
  };
}

/** Dailies keep the entire catalogue even after migrating to local tours. */
function drawPool(row: Row, unlocked: string[]) {
  const ids = shelf(row).map((r) => r.id);
  if (row.mode === 'daily') return ids;
  const known = Array.isArray(row.pool) ? row.pool.filter(ownsRelic) : [];
  const pool = [...new Set(known.filter((id) => ids.includes(id)))];
  return pool.length >= 5 ? pool : unlocked.filter((id) => ids.includes(id));
}

/** A later attempt must always be able to settle, even after a corrupt save. */
function counters(row: Row) {
  const attempt =
    count(row.attempt) && row.attempt < Number.MAX_SAFE_INTEGER
      ? row.attempt
      : 0;
  const settled = row.settledAttempt;
  return {
    attempt,
    settledAttempt: count(settled) && settled <= attempt ? settled : -1,
    score: tally(row.score) ? row.score : 0,
    rerolls: count(row.rerolls) ? row.rerolls : 0,
  };
}

/** Rewriting the content stamp must not make an older score current. A
 * converted Daily can also predate this field. A fresh briefing earns
 * every point on the new course, including after a later reload. */
function carriesPoints(value: Row, history: RunResult[], current: boolean) {
  if (!history.length) return false;
  if (!current) return true;
  return (
    value.previousPoints === true ||
    (value.previousPoints === undefined && value.updatedDaily === true)
  );
}

function restoreChallenge(value: Row, history: RunResult[], seed: number) {
  const current = playableVersion(value.contentVersion);
  const contentVersion = playableVersion(value.contentVersion)
    ? value.contentVersion
    : CONTENT_VERSION;
  const dailyDate = validDailyDate(value.dailyDate, seed, contentVersion)
    ? value.dailyDate
    : undefined;
  const previousPoints = carriesPoints(value, history, current);
  const target =
    current && !previousPoints && validChallengeTarget(value.target)
      ? value.target
      : undefined;
  return { previousPoints, target, contentVersion, dailyDate };
}

/** Check every field before turning a local checkpoint back into a playable run. */
export function readCheckpoint(
  value: unknown,
  unlocked: string[],
): RunState | null {
  if (!isRecord(value)) return null;
  const key = identity(value);
  if (!key) return null;
  const build = loadout(value);
  const route = progress(value, key);
  if (!build || !route) return null;
  const olderDaily =
    key.mode === 'daily' && !playableVersion(value.contentVersion);
  return restorePitStop({
    ...key,
    ...route,
    ...build,
    ...counters(value),
    version: 2,
    mode: olderDaily ? 'tour' : key.mode,
    updatedDaily: olderDaily || value.updatedDaily === true,
    ...restoreChallenge(value, route.history, key.seed),
    pool: drawPool(value, unlocked),
    assisted: value.assisted === true,
    rewardTaken: value.rewardTaken === true,
    luckyUsed: value.luckyUsed === true,
  });
}
