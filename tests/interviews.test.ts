import test from 'node:test';
import assert from 'node:assert/strict';
import { plate, results, type Attempt } from './support/scorecard';
import { publicityStill } from '../app/scoreboard/interviews';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { WORLDS } from '../lib/game/content';
import { stompCharge } from '../lib/game/catalogue/crash-show';

function finish(stage: number) {
  const attempt = plate(stage, true, 10);
  const { run, game, show } = attempt;
  run.stage = stage;
  run.status = stage === 8 ? 'won' : 'pitstop';
  run.attempt = stage + 1;
  game.round = run.attempt;
  game.world = stage < 3 ? 'farm' : stage < 6 ? 'office' : 'afterlife';
  game.flips = 5;
  game.outfit = { ponyId: 'buttercup', hat: 'helmet' };
  show.polka = {
    at: 7,
    chain: 3,
    index: 3,
    friend: 'eggatha',
    bodyId: 5,
    leadId: 9,
  };
  show.antics = { ...quiet, punches: 2, farts: 4, gasAt: 13, punchAt: 8 };
  show.bank = {
    state: 'banked',
    turn: 10,
    pot: 0,
    untimed: true,
    boosts: [{ at: 1.4, points: 1500, bounces: 1, perfect: 1, chain: 1 }],
  };
  show.stomp = {
    at: 16,
    x: 3800,
    y: -110,
    bodyId: 9,
    charge: stompCharge({ focusY: -110 }),
    strike: { at: 17, x: 3850, y: 0, energy: 0.5, points: 50 },
  };
  return attempt;
}

function opening(attempt: Attempt) {
  const html = results(attempt);
  const remark = html.match(/id="interview-answer"[^>]*>([^<]+)</)?.[1];
  const portrait = html.match(
    /src="(\/arcade\/curtain[^"]+\.webp\?rig=1)"/,
  )?.[1];
  if (!remark || !portrait) assert.fail('Missing interview');
  return { remark, portrait };
}

void test('the same polka and stomp on all nine stages never drown out the tour, interviewer or boss', () => {
  const cards = Array.from({ length: 9 }, (_, i) => opening(finish(i)));
  assert.equal(new Set(cards.map((c) => c.remark)).size, 9);
  assert.equal(new Set(cards.map((c) => c.portrait)).size, 4);
  assert.match(cards[8]?.portrait ?? '', /cup.webp/);
  assert.deepEqual(opening(finish(5)), cards[5]);
  const resumed = finish(4);
  resumed.game.round = 1;
  assert.deepEqual(opening(resumed), cards[4]);
});

void test('a punch, fart and silence produce three different leads. No free shot leaks backwards to the archived dance', () => {
  const attempt = finish(0);
  const devil = opening(attempt);
  attempt.show.antics = { ...quiet, punches: 2, punchAt: 9 };
  const hit = opening(attempt);
  attempt.show.antics = quiet;
  const clean = opening(attempt);
  assert.equal(new Set([devil.remark, hit.remark, clean.remark]).size, 3);
  assert.notEqual(devil.portrait, hit.portrait);
  for (const version of [7, 8, 9]) {
    attempt.game.contentVersion = version;
    assert.equal(opening(attempt).remark, 'All four of my feet are left.');
  }
});

void test('named winners react in their own voices and misses never win the trophy', () => {
  const won = finish(8);
  const voices = new Set<string>();
  for (const ponyId of [
    'buttercup',
    'bubblegum',
    'pistachio',
    'midnight',
  ] as const) {
    won.game.outfit = { ponyId, hat: 'helmet' };
    voices.add(opening(won).remark);
  }
  assert.equal(voices.size, 4);
  const loss = finish(8);
  loss.run.status = 'lost';
  const out = opening(loss);
  assert.doesNotMatch(out.portrait, /cup.webp/);
  assert.equal(voices.has(out.remark), false);
  loss.run.status = 'briefing';
  const retry = opening(loss);
  assert.notEqual(retry.remark, out.remark);
  assert.doesNotMatch(retry.portrait, /cup.webp/);
});

void test('same horse and same moves still earn a full Grand Tour and twelve distinct Quick replies', () => {
  const remarks = new Set<string>();
  for (let stage = 0; stage < 18; stage++) {
    const card = finish(stage);
    card.run.campaign = 'grand';
    card.run.status = stage === 17 ? 'won' : 'pitstop';
    card.game.world =
      (['farm', 'candy', 'office', 'carnival', 'moon', 'afterlife'] as const)[
        Math.floor(stage / 3)
      ] ?? 'farm';
    remarks.add(opening(card).remark);
  }
  assert.equal(remarks.size, 18);
  const quick = finish(0);
  quick.run.mode = 'quick';
  quick.run.status = 'won';
  remarks.clear();
  for (let round = 1; round <= 12; round++) {
    quick.game.round = round;
    const { remark, portrait } = opening(quick);
    assert.doesNotMatch(portrait, /cup.webp/);
    remarks.add(remark);
  }
  assert.equal(remarks.size, 12);
});

void test('the power and the boot appear only after a manual payout and a real strike', () => {
  const card = finish(1);
  card.game.ability = 'dentures';
  assert.match(results(card), /gear\/dentures\.webp/);
  const bank = card.show.bank;
  const paid = bank?.boosts?.[0];
  if (!bank || !paid) assert.fail('Missing bank');
  const first = opening(card).remark;
  card.game.ability = 'cod';
  assert.notEqual(opening(card).remark, first);
  for (const bounces of [6, 10]) {
    card.show.bank = { ...bank, boosts: [{ ...paid, bounces }] };
    assert.doesNotMatch(results(card), /gear\/cod\.webp/);
  }
  card.show.bank = { ...bank, closedAt: paid.at };
  assert.doesNotMatch(results(card), /gear\/cod\.webp/);
  const boot = finish(4);
  assert.match(results(boot), /stomp-office\.webp/);
  if (!boot.show.stomp) assert.fail('Missing stomp');
  delete boot.show.stomp.strike;
  assert.doesNotMatch(results(boot), /stomp-office\.webp/);
});

void test('setting two Quick records in a row still changes the pose and its follow-up', () => {
  const card = finish(0);
  card.run.mode = 'quick';
  card.run.status = 'won';
  const onStage = () => publicityStill(card.game, true, 'buttercup', card.run);
  const wind = onStage();
  card.game.round++;
  const gear = onStage();
  assert.notEqual(gear.src, wind.src);
  assert.notDeepEqual(gear.comments, wind.comments);
  card.game.contentVersion = 9;
  assert.match(onStage().src, /cup.webp/);
});

void test('flight questions distinguish a runaway brain, a sneeze and hitting the royal seat', () => {
  const card = finish(3);
  const { game } = card;
  game.airAct = {
    wingAt: 2,
    turnAt: 3,
    spitAt: 2,
    spitRotation: 0,
    brainAt: 3,
    wings: 3,
    turns: 4,
    switches: 1,
    queued: true,
  };
  assert.match(results(card), /data-pose="brain"/);
  game.airAct.brainAt = -10;
  assert.match(results(card), /data-pose="spit"/);
  if (!game.crew) assert.fail('Missing boarding order');
  game.crew.rally = { since: 1, queen: 0, hits: [{ seat: 2, at: 3, turn: 4 }] };
  assert.doesNotMatch(results(card), /data-pose="royal"/);
  game.crew.rally.queen = 2;
  assert.match(results(card), /data-pose="royal"/);
});

void test('every defeated boss gets a different line before the victory pose takes over', () => {
  const card = finish(2);
  card.game.boss = true;
  card.game.bossHits = 4;
  const answers = new Set<string>();
  for (const { id } of WORLDS) {
    card.game.world = card.run.world = id;
    answers.add(opening(card).remark);
  }
  assert.equal(answers.size, WORLDS.length);
});
