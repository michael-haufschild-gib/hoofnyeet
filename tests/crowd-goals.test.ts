import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { RHYTHM } from '../lib/game/catalogue/crash-show';
import {
  boardingOrder,
  GATE,
  passGate,
  untilGate,
} from '../lib/game/catalogue/crew';
import { modifiers, type WorldId } from '../lib/game/content';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import * as runs from '../lib/game/run';
import {
  STEP,
  act,
  applyCrashFrame,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';

const clear = {
  distance: 500,
  havoc: 2500,
  bossHits: 12,
  style: 1000,
  failed: false,
  disaster: 'Standing ovation',
  skill: 2,
};

function startBoss(stage: number, world: WorldId, revision?: number) {
  const run = runs.newRun(
    'tour',
    127,
    false,
    '',
    'one-flap',
    'classic',
    revision,
  );
  run.stage = stage;
  assert.equal(runs.beginAttempt(run, world), true);
  return run;
}

void test('each act raises the crowd requirement for both legs of a Grand Tour', () => {
  const classic = runs.newRun('tour', 127);
  const daily = runs.newRun('daily', 127);
  const grand = runs.newRun('tour', 127, false, '', 'standard', 'grand');
  const goals = (run: runs.RunState, length: number) =>
    Array.from(
      { length },
      (_, stage) => runs.objective({ ...run, stage }).badges,
    );
  const ladder = [0, 0, 1, 0, 0, 2, 0, 0, 3];
  assert.deepEqual(goals(classic, 9), ladder);
  assert.deepEqual(goals(daily, 9), ladder);
  assert.deepEqual(
    goals(grand, 18),
    [0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0, 2, 0, 0, 3, 0, 0, 3],
  );
});

void test('a missing badge spends insurance once and earlier attempts cannot supply it', () => {
  const run = startBoss(5, 'office');
  run.history.push({ ...clear }, { ...clear, badges: 3 });
  const prior = structuredClone(run.history);
  for (const result of [clear, { ...clear, badges: 1 }]) {
    const insurance = run.insurance;
    assert.equal(runs.settleAttempt(run, result, run.pool), true);
    assert.equal(run.status, 'briefing');
    assert.equal(run.result?.badges, 'badges' in result ? result.badges : 0);
    assert.equal(run.insurance, insurance - 1);
    assert.equal(run.score, 0);
    assert.equal(run.salvage, 0);
    assert.deepEqual(run.history, prior);
    assert.equal(
      runs.settleAttempt(run, { ...clear, badges: 3 }, run.pool),
      false,
    );
    assert.equal(runs.beginAttempt(run), true);
  }
  const success = { ...clear, badges: 2 };
  assert.equal(runs.settleAttempt(run, success, run.pool), true);
  assert.equal(run.status, 'pitstop');
  assert.equal(run.score, 8500);
  assert.equal(run.insurance, 1);
  assert.deepEqual(run.history, [...prior, success]);
});

void test('crowd approval never replaces distance, contacts, havoc or a successful launch', () => {
  const goal = runs.objective(startBoss(2, 'farm'));
  const result = { ...clear, badges: 1 };
  assert.equal(runs.attemptCleared(result, goal), true);
  for (const missed of [
    { distance: goal.distance - 0.01 },
    { bossHits: goal.bossHits - 1 },
    { havoc: goal.havoc - 1 },
    { failed: true },
    { badges: 4 },
    { badges: 1.5 },
    { badges: Number.NaN },
  ])
    assert.equal(runs.attemptCleared({ ...result, ...missed }, goal), false);
});

void test('regular events and Quick Play settle without any badges', () => {
  for (const run of [
    runs.newRun('tour', 127),
    runs.newRun('daily', 127),
    runs.newRun('quick', 127),
  ]) {
    const goal = runs.objective(run);
    assert.equal(goal.badges, 0);
    assert.equal(runs.attemptCleared(clear, goal, Number.NaN), true);
    assert.equal(runs.beginAttempt(run), true);
    assert.equal(runs.settleAttempt(run, clear, run.pool), true);
    assert.equal(run.status, run.mode === 'quick' ? 'won' : 'pitstop');
    assert.equal(run.score, 8500);
  }
});

void test('two airborne catches earn one badge and a restart clears all receipts', () => {
  const game = createGame();
  const first = passGate(boardingOrder('farm', 37), GATE.first, true, 0.5);
  game.crew = passGate(first, GATE.first + GATE.gap, true, 0.5);
  assert.equal(game.crew.team.length, 2);
  assert.deepEqual(runs.crowdProgress(game, 3), {
    caught: true,
    called: false,
    bounced: false,
    count: 1,
    required: 3,
    remaining: 2,
    missing: ['call', 'bounce'],
  });
  assert.deepEqual(runs.crowdProgress(game, 1).missing, []);
  assert.equal(runs.crowdProgress(game).count, 1);
  startGame(game);
  assert.equal(runs.crowdProgress(game).count, 0);
  assert.deepEqual(runs.crowdProgress(game, 1).missing, [
    'catch',
    'call',
    'bounce',
  ]);
});

// Trot without mashing and jump on the first green tick, close to the front post.
function slowLaunch(run: runs.RunState, recruit: boolean) {
  const game = createGame();
  startGame(game);
  const equipment = runs.items(run);
  const mod = applyChallenge(modifiers(equipment, run.world), run.rules);
  Object.assign(game, {
    world: run.world,
    contentVersion: run.contentVersion,
    equipment,
    mod,
    maxFlaps: mod.maxFlaps,
    flaps: mod.maxFlaps,
    reactive: true,
    boss: runs.objective(run).boss,
    seed: run.seed + run.stage * 719,
    disaster: (run.seed + run.stage) % 4,
  });
  let lastRoll = -1;
  for (let i = 0; game.phase !== 'landing' && i < 30 / STEP; i++) {
    if (game.phase === 'runup' && jumpTarget(game).ready)
      act(game, 'secondary');
    if (game.phase === 'flight' && recruit && game.crew) {
      if (game.phaseTime >= 0.85 && game.flaps) act(game, 'primary');
      const gate = game.crew.gate;
      if (
        lastRoll !== gate &&
        untilGate(gate, game.phaseTime) <= GATE.roll - 0.25
      ) {
        act(game, 'secondary');
        lastRoll = gate;
      }
    }
    stepGame(game);
  }
  assert.equal(game.phase, 'landing');
  assert.equal(game.failed, false);
  assert.equal(game.taps, 0);
  assert.ok(game.quality < 0.2);
  return game;
}

function playCrash(game: GameState, early: number) {
  const crash = new CrashWorld(game);
  try {
    const first = Math.round((RHYTHM.first - early) / STEP);
    const gap = Math.round(RHYTHM.gap / STEP);
    for (let tick = 0; game.phase === 'landing' && tick < 40 / STEP; tick++) {
      if (tick === 36) crash.action('secondary');
      if (tick < 220 && tick % 72 === 24) crash.action('primary');
      if (tick % 174 === 120 && game.wreck?.show?.waiting.length)
        crash.action('secondary');
      if (tick >= first && (tick - first) % gap === 0) crash.action('primary');
      stepGame(game);
      crash.step(STEP);
      applyCrashFrame(game, crash.snapshot());
      crash.drain();
    }
    assert.equal(game.phase, 'results');
  } finally {
    crash.dispose();
  }
}

void test('v7 kicks, the starting ability and early taps cannot earn crowd approval by themselves', async () => {
  await initPhysics();
  const run = startBoss(2, 'farm', 7);
  const game = slowLaunch(run, false);
  playCrash(game, RHYTHM.good + 0.2);
  const goal = runs.objective(run);
  assert.equal(game.wreck?.show?.lastTap?.grade, 'early');
  assert.equal(game.wreck?.kicks, 0);
  assert.equal(game.wreck?.abilityReady, false);
  const progress = runs.crowdProgress(game, goal.badges);
  assert.equal(progress.count, 0);
  assert.equal(progress.remaining, 1);
  assert.equal(runs.attemptCleared(clear, goal, progress.count), false);
});

void test('a v7 final boss accepts a real BOUNCE press without awarding a rebound', async () => {
  await initPhysics();
  const run = startBoss(8, 'afterlife', 7);
  const game = slowLaunch(run, true);
  playCrash(game, RHYTHM.good + 0.2);
  const goal = runs.objective(run);
  const show = game.wreck?.show;
  if (!show) assert.fail('Missing v7 crash crew');
  assert.equal(show.lastTap?.grade, 'early');
  assert.equal(show.bounces, 0);
  assert.equal(show.perfect, 0);
  assert.equal(show.volunteers, 0);
  assert.ok(show.calls > 0);
  const before = structuredClone(show);
  assert.equal(runs.crowdProgress(game).count, 3);
  assert.deepEqual(runs.crowdProgress(game, goal.badges).missing, []);
  assert.deepEqual(show, before);
  assert.equal(runs.attemptCleared({ ...clear, badges: 2 }, goal), false);
  for (const other of [
    { contentVersion: 8 },
    { boss: false },
    { world: 'office' as const },
  ])
    assert.equal(runs.crowdProgress({ ...game, ...other }).count, 2);
  show.calls = 0;
  assert.deepEqual(runs.crowdProgress(game, goal.badges).missing, ['call']);
  assert.equal(runs.crowdProgress({ ...game, crew: undefined }).count, 0);
  show.calls = before.calls;
  delete show.tapBadge;
  assert.deepEqual(runs.crowdProgress(game, goal.badges).missing, ['bounce']);
});

void test('v7 one flap and ordinary good rebounds can win the final boss from a slow jump at 120 Hz', async () => {
  await initPhysics();
  const run = startBoss(8, 'afterlife', 7);
  const game = slowLaunch(run, true);
  assert.equal(game.maxFlaps, 1);
  assert.equal(game.flaps, 0);
  playCrash(game, 0.2);
  const goal = runs.objective(run);
  const progress = runs.crowdProgress(game, goal.badges);
  assert.equal(game.wreck?.show?.perfect, 0);
  assert.ok((game.wreck?.show?.bounces ?? 0) > 1);
  assert.deepEqual(progress, {
    caught: true,
    called: true,
    bounced: true,
    count: 3,
    required: 3,
    remaining: 0,
    missing: [],
  });
  assert.equal(runs.attemptCleared(game, goal, progress.count), true);
  const result = {
    distance: game.distance,
    style: game.style,
    havoc: game.havoc,
    bossHits: game.bossHits,
    failed: game.failed,
    disaster: 'Standing ovation',
    badges: progress.count,
  };
  assert.equal(runs.settleAttempt(run, result, run.pool), true);
  assert.equal(run.status, 'won');
  assert.equal(run.score, runs.attemptScore(game));
  assert.equal(run.history.at(-1)?.badges, 3);
});

void test('v7 perfect rebounds can invite volunteers for act two but cannot forge an airborne catch', async () => {
  await initPhysics();
  const run = startBoss(5, 'office', 7);
  const game = slowLaunch(run, false);
  playCrash(game, 0);
  const goal = runs.objective(run);
  assert.ok((game.wreck?.show?.volunteers ?? 0) > 0);
  const progress = runs.crowdProgress(game, goal.badges);
  assert.deepEqual(progress, {
    caught: false,
    called: true,
    bounced: true,
    count: 2,
    required: 2,
    remaining: 0,
    missing: [],
  });
  assert.equal(runs.attemptCleared(game, goal, progress.count), true);
  assert.deepEqual(runs.crowdProgress(game, 3).missing, ['catch']);
});
