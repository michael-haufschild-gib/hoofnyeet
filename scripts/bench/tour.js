import assert from 'node:assert/strict';
import {
  campaignStep,
  pairsForSeed,
  selectPairs,
} from '../../lib/game/campaign.ts';
import { insuranceCapacity } from '../../lib/game/catalogue/challenge-rules.ts';
import { skillProgress } from '../../lib/game/catalogue/crowd-goals.ts';
import { hashSeed, random } from '../../lib/game/content.ts';
import {
  createTimeline,
  seekReplay,
} from '../../lib/game/playback/timeline.ts';
import { routineJudges } from '../../lib/game/routine.ts';
import {
  attemptCleared,
  attemptScore,
  availableWorlds,
  crowdProgress,
  dailyRecordKey,
  newRun,
  objective,
  price,
  tourRecordKey,
} from '../../lib/game/run.ts';
import { savedRun } from '../../lib/game/session/checkpoints.ts';
import { readSave } from '../../lib/game/storage.ts';
import { TouchPlayer } from './pilots.js';
import { launch, openSession, playFrames } from './session.js';

function pick(choices, rng) {
  return choices[Math.floor(rng() * choices.length)];
}

function firstVisit({ mode, seed, date, version }) {
  const tour = mode === 'classic' || mode === 'grand';
  const run = tour
    ? newRun('tour', seed, false, date, 'standard', mode, version)
    : newRun(mode, mode === 'daily' ? undefined : seed, false, date);
  if (tour) selectPairs(run, pairsForSeed(run.seed, run.contentVersion));
  const session = openSession(run);
  const { game } = session;
  if (run.mode !== 'daily') run.pool = [...game.save.unlocked];
  if (run.mode === 'quick') Object.assign(run, game.quickDeck.draw(run.seed));
  game.persist();
  return session;
}

// Start on a legal briefing. World and gear choices are independent from
// thumb jitter and retry count, to keep a comparison on the same course.
function destination(game) {
  const { run } = game;
  const { eventInLeg } = campaignStep(run);
  if (run.mode === 'quick' || run.result || eventInLeg) return run.world;
  const rng = random(hashSeed(run.seed + '/world/' + run.stage));
  return pick(availableWorlds(run), rng).id;
}

async function shop(game) {
  const { run } = game;
  const rng = random(hashSeed(run.seed + '/shop/' + run.stage));
  game.pitstop();
  const card = pick(run.offers, rng);
  const replace =
    run.passives.length === 4 ? pick(run.passives, rng) : undefined;
  if (card) assert.equal(game.choose(card, replace), true, card);
  assert.equal(run.rewardTaken, true);
  const before = run.insurance;
  const cost = price(run, 'insurance');
  if (before < insuranceCapacity(run.rules) && run.salvage >= cost) {
    game.insurance();
    assert.equal(run.insurance, before + 1);
  }
  await game.next();
  assert.equal(run.status, 'briefing');
  assert.equal(game.screen, 'briefing');
  return { card, bought: run.insurance - before, salvage: run.salvage };
}

function replay(game) {
  const cut = game.shareRecording();
  const timeline = createTimeline(cut.frames, cut.events, cut.appearance);
  assert.equal(timeline.duration, cut.duration);
  assert.ok(cut.duration > 0 && cut.frames.length <= 2400);
  const { frame } = seekReplay(timeline, cut.duration);
  assert.equal(frame.phase, 'landing');
  for (const key of ['world', 'distance', 'style', 'havoc', 'bossHits']) {
    assert.equal(frame[key], game.state[key], key);
  }
  return {
    seconds: +cut.duration.toFixed(3),
    frames: cut.frames.length,
    events: cut.events.length,
    highlights: timeline.landmarks.length,
  };
}

// Read the persisted bytes through the normal load and validation path.
function checkSave({ run, storage }) {
  const save = readSave(storage);
  assert.equal(save.rounds, run.attempt);
  if (run.mode === 'quick') return save;
  const checkpoint = savedRun(save, run.mode);
  if (run.status === 'won' || run.status === 'lost')
    assert.equal(checkpoint, null);
  else {
    for (const field of ['status', 'stage', 'attempt', 'score', 'insurance']) {
      assert.equal(checkpoint?.[field], run[field], 'saved ' + field);
    }
    assert.equal(checkpoint.luckyUsed, run.luckyUsed);
    assert.deepEqual(checkpoint.passives, run.passives);
    assert.equal(checkpoint.ability, run.ability);
  }
  return save;
}

function reasons(state, goal, crowd) {
  if (state.failed) return ['jump-' + state.jumpMiss];
  const missed = [];
  for (const key of ['distance', 'havoc', 'bossHits']) {
    if (state[key] < goal[key]) missed.push(key);
  }
  if (crowd.remaining) missed.push('crowd');
  if (!skillProgress(state, goal).done) missed.push(goal.skill.kind);
  return missed;
}

function checkSettlement(game, before, clear) {
  const { run, state } = game;
  const booked = run.status === 'won' || run.status === 'pitstop';
  assert.equal(game.screen, 'results');
  assert.equal(run.settledAttempt, run.attempt);
  assert.equal(booked, clear || run.mode === 'quick');
  assert.equal(run.score - before.score, booked ? attemptScore(state) : 0);
  if (!booked) {
    const lucky = !before.luckyUsed && run.luckyUsed;
    assert.equal(run.insurance, before.insurance - Number(!lucky));
    assert.equal(run.status, run.insurance ? 'briefing' : 'lost');
  }
  checkSave(game);
}

function receipt(game, before) {
  const { state, run } = game;
  const goal = objective(run);
  const crowd = crowdProgress(state, goal.badges);
  const blockers = reasons(state, goal, crowd);
  const clear = attemptCleared(state, goal);
  assert.equal(clear, !blockers.length);
  checkSettlement(game, before, clear);
  const show = state.wreck?.show;
  return {
    event: run.stage + 1,
    world: state.world,
    gear: state.equipment,
    status: run.status,
    clear,
    blockers,
    goal,
    ...run.result,
    score: run.score,
    insurance: run.insurance,
    missing: crowd.missing,
    jump: Math.round(state.quality * 100),
    air: Math.round(state.flightDistance),
    taps: state.taps,
    flips: state.flips,
    clean: state.routine?.cleanFinish,
    judges: state.routine && routineJudges(state.routine),
    jury: state.routine?.jury,
    crew: state.crew?.team.length ?? 0,
    calls: show?.calls ?? 0,
    bounces: show?.bounces ?? 0,
    boosts: show?.bank?.boosts?.length ?? 0,
    replay: replay(game),
  };
}

async function event(session, { player, hz, seed }, retry) {
  const { game } = session;
  const { run } = game;
  const before = {
    score: run.score,
    insurance: run.insurance,
    luckyUsed: run.luckyUsed,
  };
  const inputSeed = hashSeed([seed, run.stage, retry].join('/'));
  await launch(game, destination(game), hz);
  const touch = new TouchPlayer(session, player, inputSeed, hz);
  const seconds = playFrames(game, hz, touch.input);
  const row = {
    ...receipt(game, before),
    ...touch.stats(),
    seconds: +seconds.toFixed(3),
    inputSeed,
    retry,
  };
  if (run.status === 'pitstop') {
    row.shop = await shop(game);
    checkSave(game);
  }
  return row;
}

function career(game, rows) {
  const { run } = game;
  const save = checkSave(game);
  const quick = run.mode === 'quick';
  const won = run.status === 'won' && rows.at(-1).clear;
  const events = campaignStep(run).events;
  const clears = rows.filter((row) => row.clear).length;
  const daily = dailyRecordKey(run);
  const tour = tourRecordKey(run);
  assert.equal(won, clears === events);
  assert.equal(save.wins, Number(won && !quick));
  assert.equal(run.history.length, quick ? 0 : clears);
  if (won && daily) assert.equal(save.daily[daily], run.score);
  if (won && tour) assert.equal(save.tourBests[tour], run.score);
  if (quick) assert.equal(save.bestQuick, won ? run.score : 0);
  return {
    courseSeed: run.seed,
    status: run.status,
    won,
    clears,
    events,
    attempts: rows.length,
    score: run.score,
    insurance: run.insurance,
    luckyUsed: run.luckyUsed,
    stamps: save.stamps,
    hats: save.hats,
    unlocked: save.unlocked.length,
    discoveries: save.discoveries.length,
    rows,
  };
}

// One save, one set of thumbs. A loss ends the trial. A retry only happens
// when the game puts this run back in the briefing with insurance remaining.
export async function playTour(options) {
  const session = firstVisit(options);
  const { game } = session;
  const rows = [];
  let retry = 0;
  try {
    while (game.run.status === 'briefing') {
      const row = await event(session, options, retry);
      rows.push(row);
      retry = row.clear ? 0 : retry + 1;
      assert.ok(
        retry <= insuranceCapacity(game.run.rules) + 1,
        'Repeated misses did not exhaust Lucky and insurance',
      );
    }
    return { ...options, ...career(game, rows) };
  } catch (cause) {
    const { stage, world } = game.run;
    const scenario = { ...options, event: stage + 1, world, retry };
    throw new Error('Failed playtest ' + JSON.stringify(scenario), { cause });
  } finally {
    game.dispose();
  }
}
