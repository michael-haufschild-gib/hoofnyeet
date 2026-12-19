import assert from 'node:assert/strict';
import test from 'node:test';
import { eventCast } from '../lib/game/acts/casting';
import { campaignStep, type Campaign } from '../lib/game/campaign';
import { newRun, objective, type RunState } from '../lib/game/run';
import { newRoutine } from '../lib/game/routine';
import { scoreJury } from '../lib/game/acts/jury';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { levelAudio, verdictSound } from '../lib/game/catalogue/audio-assets';
import { soundPlan } from '../lib/game/audio/samples';
import { clueAt } from '../lib/game/crew/culprit';
import { stompCharge } from '../lib/game/catalogue/crash-show';
import { plate, results, words } from './support/scorecard';

function played(
  stage: number,
  campaign: Campaign = 'classic',
  mode: RunState['mode'] = 'tour',
  version = 10,
) {
  const run = newRun(mode, 71, false, undefined, 'standard', campaign, version);
  run.stage = stage;
  const { act, boss, events } = campaignStep(run);
  run.status = stage + 1 === events ? 'won' : 'pitstop';
  const goal = objective(run);
  const { game, show } = plate(2, true, version);
  const world = (['farm', 'office', 'moon'] as const)[act] ?? 'farm';
  game.world = run.world = world;
  game.boss = boss;
  game.outfit = { ponyId: 'buttercup', hat: 'helmet' };
  game.bill = eventCast(run);
  game.distance = goal.distance;
  game.bossHits = goal.bossHits;
  game.havoc = goal.havoc;
  show.bounces = 10;
  show.calls = 1;
  return { game, show, run, goal };
}

function headline(card: ReturnType<typeof played>) {
  return words(results(card).match(/<h2[^>]*>(.*?)<\/h2>/)?.[1] ?? '');
}

void test('the boot leaves evidence on cleared boss cards and answers the title question only on victory', () => {
  for (const mode of ['tour', 'daily'] as const) {
    const cases = [/cluck/i, /egg/i, /Eggatha.*boot/i];
    for (const [i, expected] of cases.entries()) {
      const card = played(i * 3 + 2, 'classic', mode);
      assert.match(headline(card), expected);
      const score = words(results(card));
      assert.match(score, i ? /boss hits/ : /1\/1 boss hit\b/);
      if (i === 2) {
        assert.match(results(card), /TOUR COMPLETE/);
        assert.match(results(card), /practice chicken/i);
      } else assert.doesNotMatch(headline(card), /Eggatha/);
    }
  }
});

void test('all six Grand clues survive retries and saved stage order, keeping every local host', () => {
  const plot = new Set<string>();
  for (let stage = 2; stage < 18; stage += 3) {
    const card = played(stage, 'grand');
    const line = headline(card);
    assert.notEqual(line, '');
    plot.add(line);
    card.run.attempt += 3;
    card.game.bill = eventCast(card.run);
    assert.equal(headline(card), line);
    if (stage !== 17) assert.doesNotMatch(line, /Eggatha/);
    else assert.match(results(card), /GRAND TOUR COMPLETE/);
  }
  assert.equal(plot.size, 6);
});

void test('loss, retry, Quick and older runs keep their own headlines and mic', () => {
  for (const version of [7, 8, 9])
    assert.doesNotMatch(
      results(played(8, 'classic', 'tour', version)),
      /Eggatha’s in the boot|practice chicken|data-clue/,
    );
  const normal = played(0);
  const quick = played(0, 'classic', 'quick');
  const last = played(8);
  for (const card of [normal, quick])
    assert.doesNotMatch(
      results(card),
      /Eggatha’s in the boot|practice chicken|data-clue/,
    );
  for (const status of ['lost', 'briefing'] as const) {
    last.run.status = status;
    assert.doesNotMatch(
      results(last),
      /Eggatha’s in the boot|practice chicken|data-clue/,
    );
  }
});

void test('a gentle result keeps the evidence but washes the blood off the feather', () => {
  for (const stage of [2, 5]) {
    const card = played(stage, 'grand');
    assert.match(results(card, true), /data-wings="true"/);
    assert.doesNotMatch(results(card), /data-wings/);
  }
  assert.doesNotMatch(results(played(8), true), /data-wings/);
});

void test('the first cluck remembers actual punches and farts with their final paddle', () => {
  const card = played(2);
  const { game, show } = card;
  game.reactive = true;
  game.routine = newRoutine();
  show.bounces = 1;
  const first = headline(card);
  show.antics = { ...quiet, punches: 12 };
  scoreJury(game);
  assert.match(headline(card), /punch/i);
  show.antics = { ...quiet, farts: 15 };
  scoreJury(game);
  assert.match(headline(card), /fart/i);
  show.antics = quiet;
  scoreJury(game);
  assert.equal(headline(card), first);
});

void test('only the cluck and last reveal book one distinct result sting each, never heard on a retry', () => {
  for (let stage = 0; stage < 18; stage++) {
    const { game, run } = played(stage, 'grand');
    const files = levelAudio(game.world, game.boss, undefined, game.bill);
    const expected =
      stage === 5 ? 'boot-cluck' : stage === 17 ? 'hen-riot' : 'win';
    for (const id of ['win', 'boot-cluck', 'hen-riot'] as const) {
      assert.equal(files.includes(id), id === expected);
      if (id === 'win') continue;
      assert.equal(
        soundPlan(game.world, files).discard.includes(id),
        id !== expected,
      );
    }
    assert.equal(verdictSound(run.status, false, game.bill), expected);
    assert.equal(verdictSound('briefing', false, game.bill), 'lose');
    assert.equal(verdictSound('lost', false, game.bill), 'lose');
    assert.equal(verdictSound('won', true, game.bill), 'lose');
  }
});

void test('a cut to the crippled boss cannot spoil the pilot and a rewind hides her again', () => {
  const { game, show } = played(8);
  show.perfect = 2;
  show.stomp = {
    at: 13,
    x: 411,
    y: -40,
    bodyId: 1,
    charge: stompCharge({ focusY: -40 }),
  };
  assert.equal(clueAt(game), undefined);
  const hit = { at: 14, x: 425, y: 0, energy: 0.9, points: 0 };
  show.stomp.strike = hit;
  assert.equal(clueAt(game), 'pilot');
  show.perfect = 1;
  assert.equal(clueAt(game), undefined);
  show.perfect = 2;
  show.calls = 0;
  assert.equal(clueAt(game), undefined);
  show.calls = 1;
  game.failed = true;
  assert.equal(clueAt(game), undefined);
  game.failed = false;
  assert.equal(clueAt(game), 'pilot');
  delete show.stomp.strike;
  assert.equal(clueAt(game), undefined);
});
