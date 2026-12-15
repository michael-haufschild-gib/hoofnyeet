import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLDS, type WorldId } from '../lib/game/content';
import { selectPairs } from '../lib/game/campaign';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { isKitWorld } from '../lib/game/catalogue/kits';
import {
  stageStamp,
  STAMP_KINDS,
  STAMP_REWARDS,
  stampById,
  stampCard,
  stampProgress,
  stampTotals,
  type StampId,
  type StampKind,
} from '../lib/game/catalogue/mastery';
import { beginAttempt, newRun, objective } from '../lib/game/run';
import { createGame } from '../lib/game/simulation';
import {
  defaultSave,
  finishRound,
  readSave,
  STORAGE_KEY,
} from '../lib/game/storage';
import { completeRound } from '../lib/game/session/session-progress';
import { pair } from './support/save-tabs';

const kinds: StampKind[] = ['flight', 'crash', 'boss'];
const stamps = WORLDS.flatMap(({ id }) =>
  kinds.map((k) => stampCard(id, k).id),
);
const bosses = WORLDS.map(({ id }) => stampCard(id, 'boss').id);

function restore(raw: unknown) {
  return readSave({
    getItem: (key) => (key === STORAGE_KEY ? JSON.stringify(raw) : null),
  });
}

function outing(
  world: WorldId,
  kind: StampKind,
  quick = false,
  assisted = false,
) {
  const run = newRun(quick ? 'quick' : 'tour', 17, assisted);
  const act = WORLDS.find((w) => w.id === world)?.act ?? 0;
  if (!quick) {
    run.stage = 3 * act + kinds.indexOf(kind);
    selectPairs(run, isKitWorld(world) ? 7 : 0);
  }
  assert.equal(beginAttempt(run, world), true);
  const s = createGame();
  const goal = objective(run);
  Object.assign(s, {
    phase: 'results',
    launched: true,
    reactive: true,
    world,
    boss: goal.boss,
    distance: Math.max(575, goal.distance),
    havoc: 1250,
    bossHits: goal.bossHits,
    flips: 3,
    landing: 'mud',
  });
  let crew = boardingOrder(world, 10);
  for (let index = 0; index < 3; index++)
    crew = passGate(crew, untilGate(index, 0), true, 0.5);
  s.crew = crew;
  const show = crashLineup(crew);
  Object.assign(show, { calls: 5, bounces: 6, perfect: 5, volunteers: 2 });
  show.bank = {
    state: 'banked',
    turn: 6,
    pot: 0,
    paid: 5000,
    boosts: [{ at: 7.42, bounces: 6, perfect: 5, chain: 6, points: 5000 }],
  };
  s.wreck = {
    bodies: [],
    headId: 1,
    time: 15,
    kicks: 0,
    abilityReady: false,
    abilityAge: 15,
    focusX: 0,
    focusY: 0,
    havoc: s.havoc,
    bossHits: s.bossHits,
    caption: '',
    flash: 0,
    synergy: '',
    show,
    settled: true,
  };
  return { s, show, run };
}

void test('every course has two practice cards and a distinct combined boss card in both tour lengths', () => {
  assert.deepEqual(STAMP_KINDS, kinds);
  assert.deepEqual(
    STAMP_REWARDS.map((r) => r.id),
    ['parasite', 'aquarium', 'choir', 'godhead'],
  );
  assert.equal(new Set(stamps).size, 36);
  assert.deepEqual(stampTotals(stamps), {
    flight: 12,
    crash: 12,
    boss: 12,
    total: 36,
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
    show.perfect = 1;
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

void test('fast landings, missing ledgers, idle reef coasting and interrupted rolls never masquerade as local feats', () => {
  const { run, s } = outing('gut', 'flight');
  s.flips = 1;
  s.landing = 'accordion';
  s.impactSpeed = 1300;
  if (!s.routine) assert.fail('missing trick ledger');
  s.routine.cleanFinish = true;
  assert.deepEqual(finishRound(defaultSave(), s, run).stamps, ['gut:flight']);
  s.phase = 'flight';
  assert.equal(stampProgress(stageStamp(run), s).done, false);
  s.phase = 'results';
  s.flips = 2;
  assert.equal(stampProgress(stageStamp(run), s).done, false);
  s.flips = 1;
  s.routine.cleanFinish = false;
  assert.equal(stampProgress(stageStamp(run), s).done, false);
  const idle = outing('reef', 'flight');
  idle.s.crew = undefined;
  assert.equal(stampProgress(stageStamp(idle.run), idle.s).done, false);
  const air = outing('jurassic', 'flight');
  const routine = air.s.routine;
  if (!routine) assert.fail('missing routine');
  routine.cleanFinish = false;
  assert.equal(stampProgress(stageStamp(air.run), air.s).done, false);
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

void test('career stamps migrate empty and unknown, nested or duplicate claims never inflate the count', () => {
  for (const version of [1, 2]) {
    const old = restore({
      version,
      rounds: 17,
      best: 900,
      hats: ['disco', 'party'],
    });
    assert.deepEqual(old.stamps, []);
    assert.deepEqual(old.hats, ['helmet', 'disco', 'party']);
    assert.equal(old.rounds, 17);
  }
  const junk = [
    null,
    {},
    2,
    ['farm:boss'],
    'constructor',
    '__proto__',
    'farm:x',
    'xx:boss',
    'reef:boss:boss',
  ];
  const invalid = restore({
    version: 2,
    stamps: [...junk, 'farm:boss', 'farm:boss'],
    hats: ['crown', 'godhead', 'aquarium', 'choir', 'parasite'],
    hat: 'choir',
  });
  assert.deepEqual(invalid.stamps, ['farm:boss']);
  assert.deepEqual(invalid.hats, ['helmet', 'crown']);
  assert.equal(invalid.hat, 'helmet');
  assert.deepEqual(
    restore({ version: 2, stamps: { farm: 'boss' } }).stamps,
    [],
  );
  const all = restore({
    version: 2,
    stamps: [...junk, ...stamps, ...stamps],
    hat: 'godhead',
  });
  assert.deepEqual(all.stamps, stamps);
  assert.equal(all.hat, 'godhead');
  assert.deepEqual(restore(all), all);
});

void test('three unique marks unlock the first hat, then only three, six and twelve unique boss wins pay', () => {
  const side = stamps.filter((s) => !s.endsWith(':boss'));
  assert.deepEqual(restore({ version: 2, stamps: side.slice(0, 2) }).hats, [
    'helmet',
  ]);
  assert.deepEqual(restore({ version: 2, stamps: side }).hats, [
    'helmet',
    'parasite',
  ]);
  for (let count = 0; count <= 12; count++) {
    const owned = bosses.slice(0, count);
    const repeat = [...owned, ...owned, ...owned];
    const current = restore({ version: 2, stamps: repeat });
    assert.equal(stampTotals(repeat).boss, count);
    assert.equal(current.hats.includes('parasite'), count >= 3);
    assert.equal(current.hats.includes('aquarium'), count >= 3);
    assert.equal(current.hats.includes('choir'), count >= 6);
    assert.equal(current.hats.includes('godhead'), count === 12);
    assert.deepEqual(current.stamps, owned);
  }
});

void test('concurrent tabs retain unique stamps and grant a hat crossed only by their union', (t) => {
  const { first, tab, reload } = pair(t);
  const second = tab().game;
  first.save.stamps = ['farm:boss', 'candy:boss'];
  second.save.stamps = ['reef:boss', 'farm:boss'];
  first.persist();
  second.persist();
  const merged = reload();
  assert.deepEqual([...merged.stamps].sort(), [
    'candy:boss',
    'farm:boss',
    'reef:boss',
  ]);
  assert.deepEqual(second.save.hats, ['helmet', 'parasite', 'aquarium']);
  assert.deepEqual(second.save.hats, merged.hats);
  assert.equal(merged.rounds, 0);
  assert.equal(merged.wins, 0);
});

void test('results publish only newly earned stamps and replayed settlement cannot bank them twice', (t) => {
  const { tab, reload } = pair(t);
  const { game: first, screens } = tab();
  const { s, run } = outing('reef', 'flight', true);
  first.state = s;
  first.run = run;
  first.screen = 'game';
  first.attemptAppearance = {
    hat: 'helmet',
    ponyId: 'buttercup',
    reduced: true,
    gentle: true,
  };
  const owned: StampId = 'reef:flight';
  first.save.stamps = [owned];
  completeRound(first);
  first.publish();
  assert.deepEqual(screens.at(-1)?.newStamps, ['reef:crash']);
  assert.deepEqual(first.newStamps, ['reef:crash']);
  assert.deepEqual(reload().stamps, ['reef:flight', 'reef:crash']);
  completeRound(first);
  assert.equal(reload().rounds, 1);
  assert.deepEqual(first.newStamps, ['reef:crash']);
  assert.equal(run.score, Math.round(s.distance * 10 + s.style + s.havoc));
  assert.equal(run.insurance, 3);
});
