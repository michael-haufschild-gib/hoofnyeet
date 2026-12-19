import {
  CONTENT_VERSION,
  playableVersion,
  availableRelics,
  dailySeed,
  modifiers,
  type WorldId,
} from './content';
import { dealRelics, eligibleRelics, salvageAward } from './catalogue/pit-stop';
import {
  insuranceCapacity,
  isChallengeRule,
  type ChallengeRule,
} from './catalogue/challenge-rules';
import {
  campaignOf,
  campaignStep,
  campaignWorlds,
  dailyPairs,
  quickWorlds,
  selectPairs,
  isCampaign,
  type Campaign,
} from './campaign';
import {
  parseChallenge,
  validChallengeTarget,
  validDailyDate,
} from './catalogue/challenge-links';
import {
  attemptCleared,
  attemptScore,
  eventObjective,
  type RunResult,
} from './catalogue/crowd-goals';

export { challengeUrl } from './catalogue/challenge-links';
export { parseChallenge, validChallengeTarget, validDailyDate };
export { attemptCleared, attemptScore, type RunResult };
export { crowdProgress } from './catalogue/crowd-goals';
export { pitOffer, rerollHint } from './catalogue/pit-stop';

/**
 * Which structure a run follows: a multi-event tour, the shared daily seed, or
 * a single throwaway event. Persisted in saves and share links verbatim.
 */
export type RunMode = 'tour' | 'daily' | 'quick';

/**
 * The entire persisted run. `version` and `contentVersion` gate migration;
 * `seed` is the uint32 the generators branch from; `stage` counts cleared
 * events from 0 and `route` records the world each stage was played on;
 * `passives` plus `ability` are the equipped relics and `pool` the ids the
 * offer draw may use; `insurance` is remaining retries and `salvage` the
 * pitstop currency; `attempt` and `settledAttempt` make settlement idempotent.
 */
export interface RunState {
  version: 2;
  contentVersion: number;
  updatedDaily?: boolean;
  /** At least one event in the bank was played on an earlier course. */
  previousPoints?: boolean;
  mode: RunMode;
  campaign: Campaign;
  /** Alternate world pairs by act. An absent mask means the original circuit. */
  pairs?: number;
  seed: number;
  stage: number;
  world: WorldId;
  route: WorldId[];
  passives: string[];
  pool: string[];
  ability: string;
  insurance: number;
  salvage: number;
  score: number;
  status: 'briefing' | 'playing' | 'pitstop' | 'won' | 'lost';
  offers: string[];
  rewardTaken: boolean;
  result: RunResult | null;
  history: RunResult[];
  attempt: number;
  settledAttempt: number;
  rerolls: number;
  assisted: boolean;
  luckyUsed: boolean;
  target?: number;
  dailyDate?: string;
  rules: ChallengeRule;
}
/**
 * Storage key this run's best daily score belongs under, or null when the run
 * is not a current-content daily whose date matches its seed.
 */
export function dailyRecordKey(run: RunState) {
  return run.mode === 'daily' &&
    !run.previousPoints &&
    run.contentVersion === CONTENT_VERSION &&
    validDailyDate(run.dailyDate, run.seed) &&
    (run.pairs ?? 0) === dailyPairs(run.dailyDate, run.contentVersion)
    ? dailyKey(run.dailyDate, run.assisted)
    : null;
}
/**
 * Storage key for one calendar day's leaderboard. Assisted play is recorded
 * separately so its scores never displace an unassisted best.
 */
export function dailyKey(date: string, assisted = false) {
  return `v${CONTENT_VERSION}:${date}${assisted ? ':assisted' : ''}`;
}
/**
 * Storage key this run's best tour score belongs under, or null when the run
 * is not a tour built from the current content revision. Tour length, rule set
 * and assistance each get their own key.
 */
export function tourRecordKey(run: RunState) {
  if (run.previousPoints) return null;
  return run.mode === 'tour' && run.contentVersion === CONTENT_VERSION
    ? `v${CONTENT_VERSION}:${campaignOf(run)}:${run.rules}${run.assisted ? ':assisted' : ''}`
    : null;
}
/**
 * Reads a stored tour key back into its parts, or null when any segment is
 * unrecognised or the revision falls outside the readable range of 6 to the
 * current content version. Never throws on malformed input.
 */
export function parseTourRecordKey(key: string) {
  const [revision, campaign, rules, assisted, ...extra] = key.split(':');
  const version = Number(revision?.slice(1));
  if (
    revision !== `v${version}` ||
    !Number.isInteger(version) ||
    version < 6 ||
    version > CONTENT_VERSION ||
    !isCampaign(campaign) ||
    !isChallengeRule(rules) ||
    (assisted !== undefined && assisted !== 'assisted') ||
    extra.length
  )
    return null;
  return { version, campaign, rules, assisted: assisted === 'assisted' };
}
/**
 * Returns `records` with this run's score stored, if the run is a completed
 * tour whose score is a safe integer and beats the existing entry. Otherwise
 * the same object comes back; the input is never mutated.
 */
export function recordTourBest(records: Record<string, number>, run: RunState) {
  const key = tourRecordKey(run);
  if (
    !key ||
    run.status !== 'won' ||
    run.history.length !== campaignStep(run).events ||
    !Number.isSafeInteger(run.score) ||
    run.score <= (records[key] ?? 0)
  )
    return records;
  return { ...records, [key]: run.score };
}
/**
 * A fresh run at the briefing of its first event. Rule set and tour length
 * apply to tour mode only and are forced back to the defaults elsewhere. An
 * omitted `seed` is derived from `date` for a daily and drawn at random
 * otherwise; either way it is stored as a uint32.
 */
export function newRun(
  mode: RunMode,
  seed?: number,
  assisted = false,
  date = new Date().toISOString().slice(0, 10),
  rules: ChallengeRule = 'standard',
  campaign: Campaign = 'classic',
  contentVersion = CONTENT_VERSION,
): RunState {
  if (mode !== 'tour') rules = 'standard';
  if (mode !== 'tour') campaign = 'classic';
  seed ??=
    mode === 'daily'
      ? dailySeed(new Date(`${date}T00:00:00.000Z`), contentVersion)
      : Math.floor(Math.random() * 0xffffffff);
  const dated = mode === 'daily' && validDailyDate(date, seed, contentVersion);
  const run: RunState = {
    version: 2,
    contentVersion,
    updatedDaily: false,
    previousPoints: false,
    mode,
    campaign,
    seed: seed >>> 0,
    stage: 0,
    world: 'farm',
    route: [],
    passives: [],
    pool: availableRelics(contentVersion).map((r) => r.id),
    ability: 'spring',
    insurance: insuranceCapacity(rules),
    salvage: 0,
    score: 0,
    status: 'briefing',
    offers: [],
    rewardTaken: false,
    result: null,
    history: [],
    attempt: 0,
    settledAttempt: -1,
    rerolls: 0,
    assisted,
    luckyUsed: false,
    rules,
    dailyDate: dated ? date : undefined,
  };
  if (run.dailyDate && contentVersion >= 8)
    selectPairs(run, dailyPairs(run.dailyDate, run.contentVersion));
  return run;
}
/**
 * The current event's distance, havoc, boss contact and crowd targets.
 * Quick Play has no requirements.
 */
export function objective(run: RunState) {
  return eventObjective(run);
}
/** A friend's link reopens a briefing where personal resume would jump
 * straight into play. Keep the same course on those retries and mid-leg. */
export function availableWorlds(run: RunState) {
  const quick = run.mode === 'quick';
  const worlds = quick ? quickWorlds(run.contentVersion) : campaignWorlds(run);
  const retry = run.status === 'briefing' && run.result !== null;
  const pin =
    run.target !== undefined && (quick || run.stage % 3 !== 0 || retry);
  return worlds.filter((world) => !pin || world.id === run.world);
}
/** Every equipped relic id: the passives followed by the active ability. */
export function items(run: RunState) {
  return [...run.passives, run.ability];
}
/**
 * Up to three useful relics drawn from this run's pool. Daily runs draw from
 * every relic. Legacy runs without a pool fall back to `unlocked`.
 */
export function offers(run: RunState, unlocked: string[]) {
  return dealRelics(run, unlocked);
}

/**
 * Migrated saves counted redraws across all stops. Reset those at briefing.
 * Keep a paid pick spent, pruning expired cards. If no useful free choices
 * remain, Continue is ready even on a tiny shared pool.
 */
export function restorePitStop(run: RunState) {
  if (run.status === 'briefing') run.rerolls = 0;
  if (run.status !== 'pitstop') return run;
  const eligible = eligibleRelics(run, run.pool);
  if (run.rewardTaken) {
    const equipped = items(run);
    run.offers = run.offers.filter(
      (card) =>
        eligible.includes(card) ||
        (equipped.includes(card) &&
          (run.mode === 'daily' || run.pool.includes(card))),
    );
    return run;
  }
  if (
    !run.offers.length ||
    new Set(run.offers).size !== run.offers.length ||
    run.offers.some((id) => !eligible.includes(id))
  )
    run.offers = offers(run, run.pool);
  run.rewardTaken = run.offers.length === 0;
  return run;
}

/**
 * Starts an attempt on `world`, mutating the run into `playing` and bumping
 * the attempt counter. Returns false, changing nothing, when the run is not
 * waiting to play or the world is not on offer for this event.
 */
export function beginAttempt(run: RunState, world = run.world) {
  if (run.status !== 'briefing' && run.status !== 'playing') return false;
  if (!availableWorlds(run).some((w) => w.id === world)) return false;
  run.world = world;
  run.route[run.stage] = world;
  run.status = 'playing';
  run.attempt++;
  run.result = null;
  return true;
}
/** The thresholds one attempt is judged against. */
type Objective = ReturnType<typeof objective>;

/**
 * Books a missed objective, mutating the run. The lucky relic absorbs the
 * first miss of a run; otherwise a policy is spent, and running out of them
 * ends the run rather than returning to the briefing.
 */
function settleFailure(run: RunState) {
  if (run.passives.includes('lucky') && !run.luckyUsed) run.luckyUsed = true;
  else run.insurance--;
  run.status = run.insurance <= 0 ? 'lost' : 'briefing';
}

/**
 * Books a cleared objective, mutating the run: the result joins the history,
 * score and salvage are credited, a Grand Tour boss refunds one policy unless
 * the rules forbid insurance, and the pitstop opens with a fresh offer — or
 * the run is won when this was the final event.
 */
function settleSuccess(
  run: RunState,
  result: RunResult,
  goal: Objective,
  unlocked: string[],
) {
  run.history.push({ ...result });
  run.score += attemptScore(result);
  const payout = salvageAward(run.contentVersion, result.havoc, goal.boss);
  run.salvage += Math.round(payout * modifiers(items(run), run.world).salvage);
  if (campaignOf(run) === 'grand' && goal.boss && run.rules !== 'uninsured')
    run.insurance = Math.min(insuranceCapacity(run.rules), run.insurance + 1);
  run.status = run.stage === campaignStep(run).events - 1 ? 'won' : 'pitstop';
  run.offers = offers(run, unlocked);
  run.rewardTaken = run.status === 'pitstop' && run.offers.length === 0;
}

/**
 * Scores the attempt just played and advances the run, mutating it. Idempotent
 * per attempt: a second call for the same attempt returns false and changes
 * nothing, as does a call while no attempt is in progress. Quick play always
 * ends as won; a tour or daily either banks the result or spends a retry.
 */
export function settleAttempt(
  run: RunState,
  result: RunResult,
  unlocked: string[],
) {
  if (run.status !== 'playing' || run.settledAttempt === run.attempt)
    return false;
  run.settledAttempt = run.attempt;
  run.result = { ...result };
  const goal = objective(run);
  if (goal.boss) run.result.badges ??= 0;
  if (run.mode === 'quick') {
    run.status = 'won';
    run.score = attemptScore(run.result);
  } else if (!attemptCleared(run.result, goal)) settleFailure(run);
  else settleSuccess(run, run.result, goal, unlocked);
  return true;
}
/**
 * Equips an offered relic, mutating the run. An active relic replaces the
 * ability; a passive fills a free slot, or replaces the id named by `replace`
 * once all four are full. Returns false, changing nothing, when the pitstop is
 * closed, a reward is already taken, the id was not offered, or no slot and no
 * valid replacement exist.
 */
export function takeRelic(run: RunState, id: string, replace?: string) {
  if (
    run.status !== 'pitstop' ||
    run.rewardTaken ||
    !run.offers.includes(id) ||
    items(run).includes(id)
  )
    return false;
  const relic = availableRelics(run.contentVersion).find((r) => r.id === id);
  if (!relic) return false;
  if (relic.category === 'active') run.ability = id;
  else if (run.passives.length < 4) run.passives.push(id);
  else {
    const i = run.passives.indexOf(replace ?? '');
    if (i < 0) return false;
    run.passives[i] = id;
  }
  run.rewardTaken = true;
  return true;
}
/** A full build can decline the free pick instead of breaking a pair. */
export function canKeepLoadout(run: RunState) {
  return (
    run.status === 'pitstop' &&
    !run.rewardTaken &&
    run.passives.length === 4 &&
    run.offers.length > 0
  );
}
/** Forfeit only the free pick. No payout, refunds or extra rerolls. */
export function keepLoadout(run: RunState) {
  if (!canKeepLoadout(run)) return false;
  run.rewardTaken = true;
  return true;
}
/** Salvage cost of one pitstop purchase, discounted 30% by the relic. */
export function price(
  run: RunState,
  type: 'insurance' | 'reroll' | 'equipment',
) {
  return Math.ceil(
    (type === 'insurance' ? 70 : type === 'equipment' ? 90 : 25) *
      (run.passives.includes('discount') ? 0.7 : 1),
  );
}
/**
 * Spends salvage on a second relic from the same offer, mutating the run.
 * Available only after the free reward has been taken. Returns false, spending
 * nothing, when the run cannot afford it or the relic cannot be equipped.
 */
export function buyEquipment(run: RunState, id: string, replace?: string) {
  const cost = price(run, 'equipment');
  if (run.status !== 'pitstop' || !run.rewardTaken || run.salvage < cost)
    return false;
  run.rewardTaken = false;
  const taken = takeRelic(run, id, replace);
  run.rewardTaken = true;
  if (taken) run.salvage -= cost;
  return taken;
}
/**
 * Spends salvage on one retry, mutating the run. Returns false, spending
 * nothing, outside the pitstop, at the rule set's cap, or when short of funds.
 */
export function buyInsurance(run: RunState) {
  const cost = price(run, 'insurance');
  if (
    run.status !== 'pitstop' ||
    run.insurance >= insuranceCapacity(run.rules) ||
    run.salvage < cost
  )
    return false;
  run.salvage -= cost;
  run.insurance++;
  return true;
}
/** True when salvage can buy at least one choice missing from the rack. */
export function canReroll(run: RunState, unlocked = run.pool) {
  return (
    run.status === 'pitstop' &&
    !run.rewardTaken &&
    run.rerolls < Number.MAX_SAFE_INTEGER &&
    run.offers.length > 0 &&
    run.salvage >= price(run, 'reroll') &&
    eligibleRelics(run, unlocked).some((id) => !run.offers.includes(id))
  );
}

/**
 * Spends salvage to advance through this stop's deck. An exhausted shop
 * leaves the player's salvage and reroll count untouched.
 */
export function reroll(run: RunState, unlocked: string[]) {
  if (!canReroll(run, unlocked)) return false;
  run.salvage -= price(run, 'reroll');
  run.rerolls++;
  run.offers = dealRelics(run, unlocked, run.offers);
  return true;
}
/**
 * Closes the pitstop and moves the run to the next event's briefing, mutating
 * it. The selected world falls back to the first course in a new act. A free
 * pick is required whenever the pool still has something to offer.
 */
export function nextStage(run: RunState) {
  const stage = run.stage + 1;
  if (run.status !== 'pitstop' || stage >= campaignStep(run).events)
    return false;
  if (!run.rewardTaken && eligibleRelics(run, run.pool).length) return false;
  const worlds = availableWorlds({ ...run, stage });
  const first = worlds[0];
  if (!first) return false;
  run.stage = stage;
  run.rerolls = 0;
  run.status = 'briefing';
  run.result = null;
  if (!worlds.some((w) => w.id === run.world)) run.world = first.id;
  return true;
}
/**
 * Starts a shared challenge at its briefing, or returns null for an invalid
 * query. An undated daily stays unranked even if its seed matches today.
 */
export function runFromChallenge(search: string): RunState | null {
  const challenge = parseChallenge(search);
  if (!challenge) return null;
  const run = newRun(
    challenge.mode,
    challenge.seed,
    challenge.assisted,
    challenge.date ?? '',
    challenge.rules,
    challenge.campaign,
    challenge.contentVersion,
  );
  if (challenge.mode !== 'quick') selectPairs(run, challenge.pairs ?? 0);
  run.target = challenge.target;
  run.pool = challenge.pool;
  run.dailyDate = challenge.date;
  if (challenge.world) run.world = challenge.world;
  if (challenge.deal) Object.assign(run, challenge.deal);
  return run;
}

function sameOuting(a: RunState, b: RunState) {
  return (
    a.world === b.world &&
    a.ability === b.ability &&
    a.passives.length === b.passives.length &&
    a.passives.every((id, i) => b.passives[i] === id)
  );
}

/**
 * True when a shared link and a checkpoint describe the same challenge.
 * Progress and tour route choices can differ. Draws depend on membership of
 * the relic pool, so the order the two players unlocked it is immaterial.
 */
export function sameChallenge(a: RunState, b: RunState) {
  if (
    !validChallengeTarget(a.target) ||
    a.target !== b.target ||
    !playableVersion(a.contentVersion) ||
    b.contentVersion !== a.contentVersion ||
    a.mode !== b.mode ||
    a.seed !== b.seed ||
    a.assisted !== b.assisted ||
    a.campaign !== b.campaign ||
    (a.pairs ?? 0) !== (b.pairs ?? 0) ||
    a.rules !== b.rules
  )
    return false;
  if (a.mode === 'daily') return a.dailyDate === b.dailyDate;
  if (a.mode === 'quick') return sameOuting(a, b);
  const remaining = new Set(a.pool);
  return (
    remaining.size === a.pool.length &&
    a.pool.length === b.pool.length &&
    b.pool.every((id) => remaining.delete(id))
  );
}
