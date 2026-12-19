import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLDS } from '../lib/game/content';
import {
  stageStamp,
  STAMP_KINDS,
  STAMP_REWARDS,
  stampById,
  stampCard,
  stampProgress,
  stampTotals,
} from '../lib/game/catalogue/mastery';
import { objective } from '../lib/game/run';
import { createGame } from '../lib/game/simulation';
import { defaultSave, finishRound } from '../lib/game/storage';
import { kinds, stamps, outing } from './support/stamp-books';

void test('every course has two practice cards and a distinct combined boss card in both tour lengths', () => {
  assert.deepEqual(STAMP_KINDS, kinds);
  assert.deepEqual(
    STAMP_REWARDS.map((r) => r.id),
    ['parasite', 'aquarium', 'choir', 'godhead'],
  );
  assert.equal(new Set(stamps).size, 54);
  assert.deepEqual(stampTotals(stamps), {
    flight: 18,
    crash: 18,
    boss: 18,
    total: 54,
  });
  for (const { id, act } of WORLDS) {
    for (const [index, kind] of kinds.entries()) {
      const card = stampCard(id, kind);
      assert.equal(card.id, id + ':' + kind);
      assert.deepEqual(stampById(card.id), card);
      assert.equal(card.world, id);
      assert.equal(card.kind, kind);
      for (const stage of [
        act * 3 + index,
        act * 6 + index,
        act * 6 + 3 + index,
      ]) {
        const run = { mode: 'tour' as const, stage, world: id };
        assert.equal(stageStamp(run).id, card.id);
        assert.equal(stageStamp({ ...run, mode: 'daily' }).id, card.id);
      }
      const fresh = createGame();
      fresh.world = id;
      assert.equal(stampProgress(card, fresh).done, false);
    }
  }
});

void test('quick play swaps the prompt at impact and credits both practice feats without spending a boss stamp', () => {
  const { run, s } = outing('reef', 'flight', true);
  s.phase = 'flight';
  assert.equal(stageStamp(run, s).id, 'reef:flight');
  assert.equal(
    stampProgress(stageStamp(run, s), s).done,
    false,
    'the last flap is still spendable',
  );
  s.phase = 'landing';
  assert.equal(stageStamp(run, s).id, 'reef:crash');
  assert.equal(stampProgress(stampCard('reef', 'flight'), s).done, true);
  assert.deepEqual(finishRound(defaultSave(), s, run).stamps, []);
  s.phase = 'results';
  const old = defaultSave();
  const before = structuredClone(run);
  const awarded = finishRound(old, s, run);
  assert.deepEqual(old.stamps, []);
  assert.deepEqual(awarded.stamps, ['reef:flight', 'reef:crash']);
  assert.deepEqual(finishRound(awarded, s, run).stamps, awarded.stamps);
  assert.deepEqual(run, before);
  assert.deepEqual(awarded.hats, finishRound(old, s).hats);
  assert.deepEqual(awarded.unlocked, finishRound(old, s).unlocked);
});

void test('the boss card requires both feats this attempt as well as every ordinary clear threshold', () => {
  for (const assisted of [false, true]) {
    const { run, s, show } = outing('reef', 'boss', false, assisted);
    const old = defaultSave();
    old.stamps = ['reef:flight', 'reef:crash'];
    const qualified = finishRound(old, s, run);
    assert.deepEqual(qualified.stamps, [
      'reef:flight',
      'reef:crash',
      'reef:boss',
    ]);
    assert.equal(qualified.hats.includes('parasite'), true);
    assert.equal(old.hats.includes('parasite'), false);
    assert.equal(stampProgress(stageStamp(run), s).done, true);
    for (const delta of [
      { bossHits: objective(run).bossHits - 1 },
      { distance: objective(run).distance - 0.01 },
      { havoc: 399 },
      { flaps: 0 },
      { launched: false },
      { failed: true },
      { world: 'farm' as const },
      { phase: 'replay' as const },
    ])
      assert.deepEqual(
        finishRound(old, { ...s, ...delta }, run).stamps,
        old.stamps,
      );
    show.perfect = 0;
    assert.equal(stampProgress(stageStamp(run), s).done, true);
    show.bounces = 1;
    assert.equal(stampProgress(stageStamp(run), s).done, false);
    assert.deepEqual(finishRound(old, s, run).stamps, old.stamps);
    const final = outing('clock', 'boss', false, assisted);
    if (final.s.crew) final.s.crew.rang = true;
    assert.deepEqual(finishRound(old, final.s, final.run).stamps, [
      ...old.stamps,
      'clock:boss',
    ]);
    final.show.calls = 0;
    assert.deepEqual(finishRound(old, final.s, final.run).stamps, old.stamps);
  }
});

void test('earned spins survive extra rolls and wipeouts but an unfinished first roll and an empty saddle never pay', () => {
  const { run, s } = outing('gut', 'flight');
  s.flips = 1;
  s.landing = 'accordion';
  s.impactSpeed = 1300;
  if (!s.routine) assert.fail('missing trick ledger');
  s.routine.cleanFinish = true;
  assert.deepEqual(finishRound(defaultSave(), s, run).stamps, ['gut:flight']);
  s.phase = 'flight';
  assert.equal(stampProgress(stageStamp(run), s).done, true);
  assert.deepEqual(finishRound(defaultSave(), s, run).stamps, []);
  s.phase = 'results';
  s.flips = 2;
  assert.equal(stampProgress(stageStamp(run), s).done, true);
  s.routine.cleanFinish = false;
  s.landing = 'cartwheel';
  assert.deepEqual(finishRound(defaultSave(), s, run).stamps, ['gut:flight']);
  s.flips = 1;
  assert.equal(stampProgress(stageStamp(run), s).done, true);
  s.flips = 0;
  assert.equal(stampProgress(stageStamp(run), s).done, false);
  s.flips = 2;
  s.crew = undefined;
  assert.equal(stampProgress(stageStamp(run), s).done, false);
  const idle = outing('reef', 'flight');
  idle.s.crew = undefined;
  assert.equal(stampProgress(stageStamp(idle.run), idle.s).done, false);
  const air = outing('jurassic', 'flight');
  const routine = air.s.routine;
  if (!routine) assert.fail('missing routine');
  routine.cleanFinish = false;
  assert.equal(stampProgress(stageStamp(air.run), air.s).done, true);
  assert.deepEqual(finishRound(defaultSave(), air.s, air.run).stamps, [
    'jurassic:flight',
  ]);
  routine.cleanFinish = true;
  assert.equal(stampProgress(stageStamp(air.run), air.s).done, true);
  air.s.flips = 2;
  assert.equal(stampProgress(stageStamp(air.run), air.s).done, false);
  for (const { id } of WORLDS) {
    const legacy = {
      ...createGame(),
      world: id,
      launched: true,
      routine: undefined,
    };
    for (const kind of kinds)
      assert.equal(stampProgress(stampCard(id, kind), legacy).done, false);
  }
});

void test('a missed horn duet, an empty flap tank and an interrupted spin still bank the right receipts on every invitation', () => {
  for (const version of [7, 8, 9, 10]) {
    const { s } = outing('clock', 'flight');
    s.contentVersion = version;
    s.phase = 'flight';
    const card = stampCard('clock', 'flight');
    if (!s.crew) assert.fail('missing boarding list');
    assert.equal(stampProgress(card, s).done, false);
    s.crew.honkAt = 6;
    assert.equal(
      s.crew.team.every((rider) => !rider.honked),
      true,
    );
    assert.equal(stampProgress(card, s).done, true);
    s.crew.team = [];
    assert.equal(stampProgress(card, s).done, false);
    for (const [id, needed] of [
      ['candy', 2],
      ['jurassic', 3],
    ] as const) {
      const game = outing(id, 'flight').s;
      game.contentVersion = version;
      game.landing = 'haystack';
      const flight = stampCard(id, 'flight');
      for (const n of [0, needed - 1, needed, needed + 1]) {
        game.flips = n;
        assert.equal(stampProgress(flight, game).done, n >= needed, id);
      }
    }
  }
});

void test('flap and spin receipts work in either order and survive the applause equipment refund', () => {
  for (const world of ['office', 'opera'] as const) {
    const { s } = outing(world, 'flight');
    const card = stampCard(world, 'flight');
    s.phase = 'flight';
    s.flips = world === 'office' ? 2 : 1;
    s.flaps = s.maxFlaps;
    assert.equal(stampProgress(card, s).done, false);
    s.flaps--;
    assert.equal(stampProgress(card, s).done, true);
    s.flips--;
    assert.equal(stampProgress(card, s).done, false);
    s.flips++;
    s.flaps++;
    s.combinations = [
      {
        id: '1-combo-organ-applause',
        kind: 'organ-applause',
        at: 3.6,
        x: 500,
        y: -60,
        vx: 320,
        vy: 10,
        seed: 1,
      },
    ];
    assert.equal(stampProgress(card, s).done, true);
  }
});

void test('previously eligible no-flap ballet, spiral and three-trick routines keep their flight stamps', () => {
  for (const world of ['office', 'afterlife', 'opera'] as const) {
    const { run, s } = outing(world, 'flight');
    if (!s.routine) assert.fail('missing trick ledger');
    s.flaps = s.maxFlaps;
    s.routine.counts = { tuck: 1, corkscrew: 1, spiral: 1 };
    s.landing = 'ballet';
    assert.deepEqual(finishRound(defaultSave(), s, run).stamps, [
      world + ':flight',
    ]);
  }
});
