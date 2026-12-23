import { campaignStep, type CampaignState } from '../campaign';
import { worldById } from '../content';
import { RINGS } from './encores/banking';
import type { GameState } from '../game-state';

/**
 * The outcome stored for a single attempt. Each crowd action can earn one
 * badge. Older results omit the count and stay valid in a tour's history.
 */
export interface RunResult {
  distance: number;
  style: number;
  havoc: number;
  failed: boolean;
  bossHits: number;
  badges?: number;
  /** Progress on this event's lesson only. Pre-lesson scores omit it. */
  skill?: number;
  disaster: string;
}

const CLASSIC_DISTANCES = [120, 180, 240, 240, 280, 320, 320, 380, 420];
const DISTANCES = [120, 180, 220, 220, 260, 300, 280, 320, 340];

interface Lesson {
  kind: 'bounce' | 'roll' | 'catch-roll' | 'perfect';
  need: number;
  label: string;
  hint: string;
}

const bounce: Lesson = {
  kind: 'bounce',
  need: 1,
  label: 'Bounce once',
  hint: 'Tap BOUNCE after landing. Use BOOST for speed.',
};
// A last-second flourish can never erase a turn the crowd already saw.
const spin: Lesson = {
  kind: 'roll',
  need: 1,
  label: 'Do one trick',
  hint: 'Use the right button in flight. One full spin counts, even if you botch the next one.',
};
const hitchhiker: Lesson = {
  kind: 'catch-roll',
  need: 1,
  label: 'Trick + rider',
  hint: 'Finish one full spin and pick up a rider. One trick can do both.',
};

const perfect: Lesson = {
  kind: 'perfect',
  need: 1,
  label: '1 bounce',
  hint: 'Bounce once after landing. Every hit counts as perfect.',
};
const pair: Lesson = {
  kind: 'perfect',
  need: 2,
  label: '2 bounces',
  hint: 'Bounce twice after landing. Both hits count as perfect.',
};

// Each boss repeats the crash lesson its previous event introduced.
const lessons = [
  undefined,
  bounce,
  bounce,
  spin,
  perfect,
  perfect,
  hitchhiker,
  pair,
  pair,
];

/** Hold the final flinch before the portrait changes and the motor cuts out. */
export const BOSS_FLINCH = 0.12;

/** Both the physical defeat and the briefing use this contact quota. */
export function bossContactTarget(act: number, contentVersion?: number) {
  return (contentVersion ?? 0) >= 8 ? 1 + act : 3 + act * 2;
}

/** Let the collision land one hit, then fire a rider on each required
 * bounce in the later acts. V8 and v9 reserved only the last hit. */
export function bossDeliveries(act: number, contentVersion = 0) {
  if (contentVersion >= 10) return act;
  return Number(contentVersion >= 8 && act > 0);
}

function distanceGoal(
  quick: boolean,
  current: boolean,
  index: number,
  extra: number,
) {
  if (quick) return 0;
  const distances = current ? DISTANCES : CLASSIC_DISTANCES;
  return (distances[index] ?? Infinity) + extra;
}

/** Grand repeats the same lesson with a longer second leg. Saved v7 tours
 * retain their original thresholds and have no additional lesson. */
export function eventObjective(
  run: Pick<CampaignState, 'mode' | 'campaign' | 'stage'> & {
    contentVersion?: number;
  },
) {
  const { act, leg, eventInLeg, boss, campaign } = campaignStep(run);
  const index = act * 3 + eventInLeg;
  const current = (run.contentVersion ?? 0) >= 8;
  const extra = campaign === 'grand' && leg % 2 === 1 ? 40 : 0;
  return {
    boss,
    distance: distanceGoal(run.mode === 'quick', current, index, extra),
    havoc: boss ? 400 + act * 200 : 0,
    crewSend: boss && bossDeliveries(act, run.contentVersion) > 0,
    bossHits: boss ? bossContactTarget(act, run.contentVersion) : 0,
    badges: boss ? act + 1 : 0,
    skill: current && run.mode !== 'quick' ? lessons[index] : undefined,
  };
}

type Objective = ReturnType<typeof eventObjective>;
type Attempt =
  | Pick<
      RunResult,
      'distance' | 'failed' | 'havoc' | 'bossHits' | 'badges' | 'skill'
    >
  | GameState;

/** One complete turn stays earned even if the next one ends in a wipeout. */
export function completedSpin(game: GameState) {
  return !!game.flips && !!game.routine?.completed;
}

/** Live poses and recordings use only receipts present at the sampled time. */
function measured(game: GameState, kind: Lesson['kind']) {
  if (kind === 'bounce') return game.wreck?.show?.bounces ?? 0;
  if (kind === 'perfect') return game.wreck?.show?.perfect ?? 0;
  if (!completedSpin(game)) return 0;
  return Number(kind === 'roll' || !!game.crew?.team.length);
}

/** Bound saved and live receipts by the number of playable sweeps. */
export function validLessonCount(count: unknown): count is number {
  return (
    typeof count === 'number' &&
    Number.isInteger(count) &&
    count >= 0 &&
    count <= RINGS.count
  );
}

function lessonCount(result: Attempt, lesson: Lesson) {
  const n =
    'wreck' in result ? measured(result, lesson.kind) : (result.skill ?? 0);
  return validLessonCount(n) ? n : 0;
}

/** Shared by HUD, result hints and settlement. No lesson in Quick Play. */
export function skillProgress(game: GameState, goal: Objective) {
  const lesson = goal.skill;
  if (!lesson) return { done: true, count: 0, need: 0, label: '', hint: '' };
  const { need, label, hint } = lesson;
  const count = Math.min(need, lessonCount(game, lesson));
  return { done: count === need, count, need, label, hint };
}

type CrowdFrame = Pick<
  GameState,
  'crew' | 'wreck' | 'contentVersion' | 'boss' | 'world'
>;

/** Only the last v7 act demands all three badges. Once a rider is aboard,
 * a real BOUNCE press suffices there. A fumble never buys a first badge,
 * extra relic, propulsion or points. */
export function acceptsBounceTap(game: CrowdFrame) {
  if (
    game.contentVersion !== 7 ||
    !game.boss ||
    worldById(game.world).act !== 2
  )
    return false;
  if (!game.wreck) return true;
  return !!(game.wreck.show?.tapBadge && game.crew?.team.length);
}

function bounceBadge(game: CrowdFrame) {
  const show = game.wreck?.show;
  if ((show?.bounces ?? 0) > 0) return true;
  return show?.lastTap?.grade === 'early' && acceptsBounceTap(game);
}

/**
 * Read this attempt's receipts in flight, on impact or from a recorded frame.
 * Volunteers can make deliveries. Only airborne recruits earn the catch badge.
 * Until the target is met, missing lists every action that could still help.
 */
export function crowdProgress(game: CrowdFrame, required = 0) {
  const show = game.wreck?.show;
  const caught = (game.crew?.team.length ?? 0) > 0;
  const called = (show?.calls ?? 0) > 0;
  const bounced = bounceBadge(game);
  const count = Number(caught) + Number(called) + Number(bounced);
  const remaining = Math.max(0, required - count);
  const missing: ('catch' | 'call' | 'bounce')[] = [];
  if (remaining > 0) {
    if (!caught) missing.push('catch');
    if (!called) missing.push('call');
    if (!bounced) missing.push('bounce');
  }
  return { caught, called, bounced, count, required, remaining, missing };
}

/** Live frames supply the earned count directly. Settled results already carry it. */
export function attemptCleared(
  result: Attempt,
  goal: Objective,
  earned?: number,
) {
  if (
    result.failed ||
    !(
      result.distance >= goal.distance &&
      result.havoc >= goal.havoc &&
      result.bossHits >= goal.bossHits
    )
  )
    return false;
  if (goal.skill && lessonCount(result, goal.skill) < goal.skill.need)
    return false;
  if (!goal.boss) return true;
  const badges =
    earned ??
    ('wreck' in result ? crowdProgress(result).count : (result.badges ?? 0));
  return Number.isInteger(badges) && badges >= goal.badges && badges <= 3;
}

/** Give the reveal and its soundtrack the same receipts. A boss may have
 * lost its last tooth while the player still needs a ride or another bounce. */
export function clueAt(s: GameState) {
  const boot = s.bill?.boot;
  if (!boot || !s.boss || !s.wreck?.show?.stomp?.strike) return;
  const goal = eventObjective({ ...boot, contentVersion: s.contentVersion });
  return attemptCleared(s, goal) ? boot.clue : undefined;
}

/** Each metre earns ten points, plus the full style and havoc totals. */
export function attemptScore(
  result: Pick<RunResult, 'distance' | 'style' | 'havoc'>,
) {
  return Math.round(result.distance * 10 + result.style + result.havoc);
}
