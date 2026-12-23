import { eventObjective, skillProgress } from '../catalogue/crowd-goals';
import { verdictSound } from '../catalogue/audio-assets';
import { recordPose } from './capture';
import { restartChallenge, savedRun } from './checkpoints';
import { copyData } from '../data/copy';
import { createGame } from '../simulation';
import { worldById } from '../content';
import { finishRound } from '../storage';
import { saveIncident } from '../sharing';
import { incidentDetails } from '../sharing/story';
import {
  isCampaign,
  pairsForSeed,
  selectPairs,
  type Campaign,
} from '../campaign';
import {
  newRun,
  crowdProgress,
  runFromChallenge,
  sameChallenge,
  settleAttempt,
  recordTourBest,
  dailyRecordKey,
  type RunMode,
  type RunState,
} from '../run';
import type { GameSession } from './session-view';

/**
 * Restores a shared challenge from the page's query string, leaving the
 * session on its briefing.
 *
 * A link that carries no challenge is ignored, so a plain visit still opens
 * on the home screen.
 */
export function startChallengeLink(c: GameSession, search: string) {
  const linked = runFromChallenge(search);
  if (!linked) return;
  const saved = c.save.linked;
  c.run = saved && sameChallenge(linked, saved) ? copyData(saved) : linked;
  c.screen = c.run.status === 'pitstop' ? 'pitstop' : 'briefing';
}

// Stage zero already has something to lose at its first pit stop.
// An unscored opening attempt and a friend's own rematch cost nothing.
function earnedTour(c: GameSession, mode: RunMode, challenge?: RunState) {
  if (mode !== 'tour' || challenge) return;
  const tour = savedRun(c.save, 'tour');
  if (!tour || tour.target !== undefined) return;
  return tour.stage > 0 || tour.status === 'pitstop' || tour.score > 0
    ? tour
    : undefined;
}

function canBegin(
  c: GameSession,
  mode: RunMode,
  challenge?: RunState,
  retire?: RunState,
) {
  if (!c.ready || c.graphicsLost) return false;
  if (retire && c.screen !== 'home') return false;
  const daily = savedRun(c.save, 'daily');
  if (!c.refreshProgress(c.screen === 'results')) return false;
  // A suspended title's Daily button may still mean Play. Refresh it before
  // letting the player replace a stop they haven't seen yet.
  return (
    mode !== 'daily' ||
    challenge !== undefined ||
    daily === savedRun(c.save, 'daily')
  );
}

// Newcomers start at the farm. Roll the three pairs in advance on later
// tours, so a friend's link carries the same choices, including swaps.
function personalSetup(c: GameSession, run: RunState) {
  if (run.mode === 'tour' && c.save.rounds > 0)
    selectPairs(run, pairsForSeed(run.seed, run.contentVersion));
  if (run.mode !== 'daily') run.pool = [...c.save.unlocked];
}

/**
 * Starts a fresh run or returns the exact personal checkpoint at risk.
 * Each save replaces its checkpoint with a new object. A late or repeated
 * confirmation cannot spend approval for a different tour.
 *
 * Does nothing while a stage is still loading or the picture is lost,
 * because the first course could not be prepared. The daily run keeps its own
 * fixed pool rather than the save's unlocked set.
 */
export function beginRun(
  c: GameSession,
  mode: RunMode,
  campaign: Campaign = c.save.campaign,
  challenge?: RunState,
  retire?: RunState,
) {
  if (!canBegin(c, mode, challenge, retire)) return;
  const protectedTour = earnedTour(c, mode, challenge);
  if (protectedTour !== retire) return protectedTour;
  c.error = '';
  c.preparation = null;
  c.run = challenge
    ? restartChallenge(challenge)
    : newRun(mode, undefined, false, undefined, c.save.challenge, campaign);
  if (!challenge) personalSetup(c, c.run);
  // Unscored Quick rematches keep the same venue and kit but book new acts.
  if (mode === 'quick' && c.run.target === undefined)
    c.run.seed = c.repertoire.pick(c.run.seed, c.run.contentVersion);
  c.state = createGame(c.state.round);
  c.fresh = mode !== 'quick' || c.screen === 'home';
  c.screen = 'briefing';
  c.releaseAttempt();
  if (c.graphics?.ready) c.graphics.reset();
  c.persist();
  // Quick goes straight into launchLevel in this same gesture.
  if (mode !== 'quick') void c.audio.unlock();
  c.publish();
  return undefined;
}

/**
 * Picks the storyline for a tour that has not started yet.
 *
 * Ignored once the first attempt is under way, or on a shared challenge whose
 * storyline came with the link, so a run's identity cannot change mid-flight.
 */
export function chooseCampaign(c: GameSession, campaign: Campaign) {
  const run = c.run;
  if (
    !isCampaign(campaign) ||
    !run ||
    run.mode !== 'tour' ||
    run.stage !== 0 ||
    run.attempt !== 0 ||
    run.status !== 'briefing' ||
    run.target !== undefined ||
    c.preparation
  )
    return;
  run.campaign = campaign;
  c.save = c.settings.edit(c.save, 'campaign', campaign);
  c.persist();
  c.publish();
}

function disasterName(game: GameSession['state']) {
  const world = worldById(game.world);
  return world.disasters[game.disaster % world.disasters.length] ?? world.name;
}

/** Settle this frame against a live run or a detached retry checkpoint. */
function scoreAttempt(c: GameSession, run: RunState) {
  const goal = eventObjective(run);
  settleAttempt(
    run,
    {
      distance: c.state.distance,
      style: c.state.style,
      havoc: c.state.havoc,
      failed: c.state.failed,
      bossHits: c.state.bossHits,
      badges: crowdProgress(c.state).count,
      ...(goal.skill ? { skill: skillProgress(c.state, goal).count } : {}),
      disaster: disasterName(c.state),
    },
    c.save.unlocked,
  );
}

/**
 * A missed launch cannot recover. Spend Lucky or insurance on a copy so
 * reloading cannot refund the miss. The live run still needs the final
 * wreck totals, and only results should grant unlocks or write the clip.
 */
export function checkpointMiss(c: GameSession) {
  const run = c.run;
  if (
    !c.state.failed ||
    !run ||
    run.mode === 'quick' ||
    run.status !== 'playing'
  )
    return;
  const retry = copyData(run);
  scoreAttempt(c, retry);
  c.persist(retry);
}

/** Scores the attempt against the run, then banks any record it just set. */
function settleRun(c: GameSession, run: RunState) {
  scoreAttempt(c, run);
  if (run.status !== 'won' || run.mode === 'quick') return;
  c.save.wins++;
  const records = recordTourBest(c.save.tourBests, run);
  c.newTourBest = records !== c.save.tourBests;
  c.save.tourBests = records;
  if (run.mode !== 'daily') return;
  const key = dailyRecordKey(run);
  if (key) c.save.daily[key] = Math.max(c.save.daily[key] ?? 0, run.score);
}

/**
 * Banks one finished attempt: records, unlocks, run progress and the incident.
 *
 * Guarded by the round number, so a phase that settles across several frames
 * only ever scores once. Saving the incident is fire-and-forget.
 */
export function completeRound(c: GameSession) {
  if (c.savedRound === c.state.round) return;
  c.savedRound = c.state.round;
  recordPose(c);
  bankAttempt(c);
  c.screen = 'results';
  c.audio.event({
    kind: 'record',
    sound: verdictSound(c.run?.status, c.state.failed, c.state.bill),
    x: c.state.x,
    y: 0,
  });
}

/** Award permanent unlocks and save this attempt to the scrapbook. */
function bankAttempt(c: GameSession) {
  c.refreshProgress();
  c.newBest = c.state.distance > c.save.best;
  const next = finishRound(c.save, c.state, c.run);
  c.newQuickBest = next.bestQuick > c.save.bestQuick;
  c.newStamps = next.stamps.filter((id) => !c.save.stamps.includes(id));
  c.newHats = next.hats.filter((h) => !c.save.hats.includes(h));
  c.newGear = next.unlocked.filter((id) => !c.save.unlocked.includes(id));
  c.save = next;
  if (c.run) settleRun(c, c.run);
  const created = Date.now();
  const attempt = c.attemptAppearance;
  void saveIncident({
    id: `incident-${created}`,
    name: incidentDetails(c.state).headline,
    distance: c.state.distance,
    havoc: c.state.havoc,
    created,
    recording: c.shareRecording(),
  }).then((saved) => {
    if (saved || c.disposed || c.attemptAppearance !== attempt) return;
    c.archiveFailed = true;
    c.publish();
  });
  c.persist();
  c.syncPreferences();
}
