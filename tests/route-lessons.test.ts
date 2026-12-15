import { ringAt } from '../lib/game/catalogue/encores/banking';
import { until } from './support/encore';
import { initPhysics, CrashWorld } from '../lib/game/crash';
import { WORLDS } from '../lib/game/content';
import assert from 'node:assert/strict';
import test from 'node:test';
import { boardingOrder, GATE, passGate } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import {
  eventObjective,
  skillProgress,
  attemptCleared,
  crowdProgress,
} from '../lib/game/catalogue/crowd-goals';
import { newRoutine } from '../lib/game/routine';
import { createGame, STEP } from '../lib/game/simulation';
import { replayFrame } from '../lib/game/replay';
import {
  beginAttempt,
  newRun,
  settleAttempt,
  objective,
  attemptScore,
} from '../lib/game/run';

const score = {
  distance: 600,
  style: 950,
  havoc: 1400,
  failed: false,
  bossHits: 8,
  badges: 3,
  disaster: 'No refunds',
};
function target(stage: number, contentVersion = 8) {
  return eventObjective({
    mode: 'tour',
    campaign: 'classic',
    stage,
    contentVersion,
  });
}
function landed() {
  const game = createGame();
  Object.assign(game, {
    distance: score.distance,
    havoc: score.havoc,
    style: score.style,
    bossHits: score.bossHits,
    phase: 'landing',
    launched: true,
    reactive: true,
    time: 1,
  });
  const crew = passGate(boardingOrder('farm', 10), GATE.first, true, 0.5);
  const show = crashLineup(crew);
  game.crew = crew;
  game.routine = { ...newRoutine(), cleanFinish: true };
  game.flips = 1;
  game.wreck = {
    bodies: [],
    time: 0.5,
    kicks: 0,
    abilityReady: false,
    abilityAge: 0.5,
    focusX: 0,
    focusY: 0,
    havoc: game.havoc,
    bossHits: game.bossHits,
    caption: '',
    flash: 0,
    synergy: '',
    show,
  };
  return { game, show };
}

void test('each v8 act teaches one air choice, one crash move, then repeats that move on its boss with another badge', () => {
  const lesson = [
    undefined,
    'bounce',
    'bounce',
    'clean-roll',
    'perfect',
    'perfect',
    'catch-clean',
    'perfect',
    'perfect',
  ];
  const counts = [0, 1, 1, 1, 1, 1, 1, 2, 2];
  for (const campaign of ['classic', 'grand'] as const) {
    for (let stage = 0; stage < (campaign === 'classic' ? 9 : 18); stage++) {
      const i =
        campaign === 'classic'
          ? stage
          : Math.floor(stage / 6) * 3 + (stage % 3);
      const run = newRun('tour', 11, false, '', 'standard', campaign);
      assert.equal(run.contentVersion, 9);
      const goal = objective({ ...run, stage });
      assert.equal(goal.skill?.kind, lesson[i]);
      assert.equal(goal.skill?.need ?? 0, counts[i]);
      assert.equal(goal.badges, i % 3 === 2 ? 1 + Math.floor(i / 3) : 0);
      assert.equal(goal.skill?.kind, target(i).skill?.kind);
      if (goal.skill) {
        const reading = skillProgress(createGame(), goal);
        assert.equal(reading.count, 0);
        assert.equal(reading.done, false);
        assert.ok(reading.label.length > 0 && reading.hint.length > 0);
      }
    }
  }
  for (let stage = 0; stage < 9; stage++) {
    assert.equal(target(stage, 7).skill, undefined);
    assert.ok(attemptCleared(score, target(stage, 7)));
  }
  const quick = newRun('quick', 77);
  assert.equal(objective(quick).skill, undefined);
  assert.equal(beginAttempt(quick), true);
  assert.equal(settleAttempt(quick, score, quick.pool), true);
  assert.equal(quick.score, attemptScore(score));
});

void test('a clean landing after a roll needs a catch as well in the last act', () => {
  const { game } = landed();
  for (const stage of [3, 6]) {
    const goal = target(stage);
    assert.equal(skillProgress(game, goal).done, true);
    assert.equal(attemptCleared(game, goal), true);
    for (const patch of [
      { flips: 0 },
      { routine: undefined },
      { routine: newRoutine() },
    ]) {
      assert.equal(attemptCleared({ ...game, ...patch }, goal), false);
    }
    assert.equal(
      attemptCleared({ ...game, crew: undefined }, goal),
      stage === 3,
    );
  }
});

void test('a replay shows bounces before its cursor and a banked result uses its own count', () => {
  const { game, show } = landed();
  Object.assign(show, { calls: 1, bounces: 3, perfect: 1 });
  const second = structuredClone(game);
  second.time = 2;
  const later = second.wreck?.show;
  if (!later) assert.fail('No second act');
  later.perfect++;
  const goal = target(8);
  for (const time of [1, 1.5, 2]) {
    const frame = replayFrame([game, second], time);
    const progress = skillProgress(frame, goal);
    assert.equal(progress.count, time < 2 ? 1 : 2);
    assert.equal(
      attemptCleared(frame, goal, crowdProgress(frame).count),
      time === 2,
    );
  }
  for (const skill of [undefined, 0, 1, -1, 2.3, NaN, 11]) {
    assert.equal(attemptCleared({ ...score, skill }, goal), false);
  }
  for (const skill of [2, 6, 7, 10])
    assert.equal(attemptCleared({ ...score, skill }, goal), true);
  assert.equal(attemptCleared({ ...score, skill: 2, badges: 2 }, goal), false);
});

void test('mashing good bounces cannot satisfy a gold target or carry progress between attempts', () => {
  const run = newRun('tour', 42);
  run.stage = 8;
  const { game, show } = landed();
  Object.assign(show, { calls: 4, bounces: 6, perfect: 0 });
  assert.equal(attemptCleared(game, objective(run), 3), false);
  assert.equal(attemptCleared(game, target(2), 3), true);
  assert.equal(beginAttempt(run, 'moon'), true);
  const result = { ...score, skill: 1 };
  assert.equal(settleAttempt(run, result, run.pool), true);
  assert.equal(run.score, 0);
  assert.equal(run.insurance, 2);
  assert.equal(beginAttempt(run), true);
  assert.equal(settleAttempt(run, result, run.pool), true);
  assert.equal(run.status, 'briefing');
  assert.equal(beginAttempt(run), true);
  assert.equal(settleAttempt(run, { ...score, skill: 2 }, run.pool), true);
  assert.equal(run.status, 'won');
  assert.equal(run.history.length, 1);
});

function proceeds(havoc: number, stage = 0, revision = 8, bonus = false) {
  const run = newRun('tour', 27, false, '', 'standard', 'classic', revision);
  run.stage = stage;
  if (bonus) run.passives = ['salvage'];
  assert.equal(beginAttempt(run), true);
  assert.equal(
    settleAttempt(run, { ...score, skill: 1, havoc }, run.pool),
    true,
  );
  assert.equal(run.status, 'pitstop');
  return run.salvage;
}

void test('a win pays a choice between a redraw now and insurance or more kit later, with a capped bonus and v7 costs left intact', () => {
  assert.equal(proceeds(1800), 34);
  assert.equal(proceeds(2100), 36);
  assert.equal(proceeds(2400, 2), 54);
  assert.equal(proceeds(90000), 64);
  assert.equal(proceeds(90000, 2), 79);
  assert.equal(proceeds(1800, 0, 8, true), 48);
  assert.equal(proceeds(1800, 0, 7), 95);
  assert.equal(proceeds(1800, 0, 7, true), 133);
});

function liveBoss(world: (typeof WORLDS)[number]['id'], caught: boolean) {
  const { game } = landed();
  const team = boardingOrder(world, 10);
  Object.assign(game, {
    world,
    boss: true,
    vx: 720,
    vy: 550,
    impactX: 2800,
    crew: caught ? passGate(team, GATE.first, true, 0.5) : team,
  });
  return new CrashWorld(game);
}

function crowdTheBoss(arena: CrashWorld) {
  // Stepping the arena may add new cast members. Send only the original cast.
  const originals = Array.from(arena.pieces.values());
  const host = originals.find((p) => p.boss);
  if (!host) assert.fail('Missing machine');
  for (const piece of originals) {
    if (piece.boss || !piece.body.isValid()) continue;
    const pos = host.body.translation();
    piece.body.setTranslation({ x: pos.x - 1.7, y: pos.y }, true);
    piece.body.setLinvel({ x: 18, y: 0 }, true);
    piece.activated = true;
    for (let i = 0; i < 5; i++) arena.step(STEP);
  }
  return host.body.handle;
}

void test('Act I welcomes a first bounce, Act II and III reserve the last boss hit for an aimed guest or volunteer', async () => {
  await initPhysics();
  for (const { id, act } of WORLDS) {
    const goal = target(act * 3 + 2);
    assert.equal(goal.bossHits, 1 + act);
    assert.equal(goal.crewSend, act > 0);
    const caught = act === 2;
    const arena = liveBoss(id, caught);
    try {
      const host = crowdTheBoss(arena);
      until(arena, 1.45);
      const waiting = arena.snapshot();
      assert.equal(waiting.bossHits, act || 1, id);
      assert.equal(
        waiting.carnage?.cues.some((c) => c.kind === 'boss'),
        act === 0,
        id,
      );
      arena.action('primary');
      const sent = arena.snapshot();
      assert.equal(sent.show?.calls, 1, id);
      assert.equal(sent.show?.volunteers, Number(!caught), id);
      assert.equal(
        sent.show?.lastCall?.bossId,
        act === 0 ? undefined : host,
        id,
      );
      assert.equal(sent.bossHits, goal.bossHits, id);
      const cue = sent.carnage?.cues.find((c) => c.kind === 'boss');
      assert.equal(cue?.bodyId, host, id);
      if (act > 0) {
        assert.equal(sent.bossHit?.at, sent.show?.lastCall?.at, id);
        assert.equal(cue?.at, sent.show?.lastCall?.at, id);
        assert.equal(waiting.bossHits, act, id);
      }
      until(arena, sent.time + 0.17);
      arena.action('secondary');
      const boosted = arena.snapshot().show?.bank;
      assert.equal(boosted?.state, 'live', id);
      assert.ok((boosted?.paid ?? 0) > 0, id);
      until(arena, ringAt(sent.show?.bank?.turn ?? 0));
      arena.action('primary');
      assert.equal(arena.snapshot().show?.calls, 2, id);
      assert.equal(arena.snapshot().show?.lastCall?.bossId, undefined, id);
      until(arena, sent.time + 2);
      const end = arena.snapshot();
      assert.equal(end.bossHits, goal.bossHits, id);
      assert.equal(
        end.carnage?.cues.filter((c) => c.kind === 'boss').length,
        1,
        id,
      );
    } finally {
      arena.dispose();
    }
  }
});

void test('the landing lesson promises perfect bounces without aiming', () => {
  for (const stage of [4, 5, 7, 8]) {
    const move = skillProgress(createGame(), target(stage));
    assert.match(move.hint, /bounce.*perfect/i);
    assert.doesNotMatch(move.hint, /wait for|green|gold star/i);
  }
});
