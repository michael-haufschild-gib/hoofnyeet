import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RHYTHM,
  reboundAt,
  STOMP_READY,
} from '../lib/game/catalogue/crash-show';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { spendKicks, until, untilGold } from './support/encore';
import { FEATS } from '../lib/game/catalogue/stamps/feats';
import { RINGS, ringAt } from '../lib/game/catalogue/encores/banking';
import {
  stageStamp,
  stampCard,
  stampProgress,
} from '../lib/game/catalogue/mastery';
import { WORLDS, type WorldId } from '../lib/game/content';
import { createClock } from '../lib/game/simulation';
import { takeoff, flyLesson } from './support/mastery';

void test('all twelve lessons can catch a boss guest and earn the aerial stamp at phone cadence, with one wing or a heavy jetpack', () => {
  for (const { id } of WORLDS)
    for (const hz of [15, 60])
      for (const kit of [
        { gear: ['spring'], one: true },
        {
          gear: ['rocket', 'heavy', 'tailwind', 'acrobat', 'spring'],
          one: false,
        },
        {
          gear: ['wings', 'feather', 'tailwind', 'beans', 'spring'],
          one: false,
        },
      ]) {
        const game = flyLesson(id, kit.gear, kit.one, hz);
        const label = [id, hz, kit.gear.join('/')].join(' ');
        assert.equal(game.phase, 'landing', label);
        assert.ok((game.crew?.team.length ?? 0) > 0, label);
        const practice = stampProgress(stampCard(id, 'flight'), game);
        const finale = stampProgress(stampCard(id, 'boss'), game);
        assert.equal(practice.done, true, label + ' ' + practice.label);
        assert.equal(finale.flight, true, label);
        assert.equal(finale.done, false, label + ' still owes the wreck feat');
        if (id === 'gut' && kit.gear.includes('rocket')) {
          assert.equal(game.landing, 'accordion', label);
          assert.equal(game.flips, 1, label);
        }
      }
});

void test('every v7 crash card accepts a real tap sequence without a special guest act, bonus equipment or leaked replay receipts', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    const game = flyLesson(id, ['spring'], false, 15);
    game.boss = true;
    game.contentVersion = 7;
    const card = stageStamp({
      mode: 'tour',
      stage: 1,
      world: id,
      contentVersion: 7,
    });
    assert.doesNotMatch(card.task, /bank/i);
    const crash = new CrashWorld(game);
    try {
      spendKicks(crash);
      crash.action('secondary');
      game.wreck = crash.snapshot();
      const opening = game.wreck;
      assert.equal(stampProgress(card, game).done, false, id);
      for (let index = 0; index < RHYTHM.count; index++) {
        const beat = reboundAt(index);
        until(crash, beat);
        crash.action('primary');
        until(crash, beat + 0.2);
        crash.action('secondary');
      }
      if (id === 'afterlife') {
        game.wreck = crash.snapshot();
        assert.equal(stampProgress(card, game).done, false, 'stomp must land');
        until(crash, STOMP_READY + 0.1);
        crash.action('primary');
        until(crash, 17);
      }
      game.wreck = crash.snapshot();
      const receipt = stampProgress(card, game);
      assert.equal(receipt.done, true, id + ' ' + receipt.label);
      assert.equal(stampProgress(stampCard(id, 'boss'), game).done, true, id);
      assert.equal(
        stampProgress(card, { ...game, wreck: opening }).done,
        false,
        id,
      );
    } finally {
      crash.dispose();
    }
  }
});

void test('a wreck lesson that depends on a passenger gives an airborne cue before the last guest passes', () => {
  for (const [world, task] of [
    ['farm', '0/1 guest'],
    ['feast', '0/2 guests'],
    ['office', '0/3 guests'],
    ['moon', '0/3 guests'],
    ['carnival', '0/1 guest'],
  ] as const) {
    const s = takeoff(world, ['spring'], false);
    createClock().advance(s, 1 / 15);
    assert.equal(s.phase, 'flight');
    const card = stampCard(world, 'crash');
    const hint = stampProgress(card, s);
    assert.equal(hint.label, task, world);
    assert.equal(hint.done, false, world);
  }
});

function targetCount(world: WorldId, team: number) {
  const hits = {
    farm: 1,
    candy: team + 1,
    carnival: 1,
    office: 3,
    moon: 4,
    afterlife: 2,
    reef: 2,
    feast: 2,
    jurassic: 3,
    opera: Math.max(2, team + 1),
    gut: team + 2,
    clock: 6,
  };
  return hits[world];
}

function boost(crash: CrashWorld) {
  until(crash, crash.elapsed + 0.23);
  crash.action('secondary');
}

void test('advertised BOOST choices earn each new wreck and combined card with real guest sends at phone cadence', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    const game = flyLesson(id, ['spring'], false, 15);
    game.boss = true;
    const card = stampCard(id, 'crash');
    assert.match(card.task, /boost/i, id);
    assert.doesNotMatch(card.hint, /\b(bank|kick|call|stomp)\b/i, id);
    const crash = new CrashWorld(game);
    try {
      const needed = targetCount(id, game.crew?.team.length ?? 0);
      assert.ok(needed <= RINGS.count, id);
      let before = crash.snapshot();
      for (let i = 0; i < needed; i++) {
        untilGold(crash, i);
        before = crash.snapshot();
        crash.action('primary');
        if (id === 'feast' && i === 0) boost(crash);
      }
      game.wreck = crash.snapshot();
      if (needed !== RINGS.interval && needed < RINGS.count) {
        before = game.wreck;
        const prompt = stampProgress(card, game);
        assert.equal(prompt.done, false, id);
        assert.equal(prompt.label, 'BOOST next', id);
        until(crash, crash.elapsed + 0.2);
        game.wreck = crash.snapshot();
        assert.equal(stampProgress(card, game).label, 'BOOST now', id);
        boost(crash);
        game.wreck = crash.snapshot();
      }
      const result = stampProgress(card, game);
      assert.equal(result.done, true, id + ' ' + result.label);
      assert.equal(stampProgress(stampCard(id, 'boss'), game).done, true, id);
      assert.equal(
        stampProgress(card, { ...game, wreck: before }).done,
        false,
        id,
      );
      if (needed !== RINGS.interval && needed < RINGS.count) {
        assert.equal(game.wreck.show?.bank?.state, 'live', id);
        until(crash, ringAt(needed) + RINGS.green + 0.05);
        game.wreck = crash.snapshot();
        assert.equal(
          game.wreck.show?.bank?.state,
          needed === RINGS.count - 1 ? 'banked' : 'live',
          id,
        );
        assert.equal(game.wreck.show?.bank?.last?.grade, 'perfect', id);
        assert.equal(
          stampProgress(card, game).done,
          true,
          id + ' spent boost protected',
        );
      }
    } finally {
      crash.dispose();
    }
  }
});

void test('a delay keeps paid boosts and an automatic sixth pays the held streak but cannot undo a mistimed first boost', async () => {
  await initPhysics();
  for (const [id, spend, rounds, win] of [
    ['afterlife', 1, 6, false],
    ['afterlife', 2, 6, true],
    ['afterlife', 3, 6, false],
    ['reef', 0, 2, false],
    ['reef', 2, 3, true],
    ['reef', 0, 6, true],
    ['feast', 0, 6, false],
    ['feast', 1, 6, true],
    ['moon', 3, 6, false],
    ['moon', 4, 6, true],
    ['clock', 0, 5, false],
    ['clock', 1, 6, false],
    ['clock', 0, 6, true],
    ['clock', 0, 10, true],
    ['clock', 1, 10, false],
    ['moon', 3, 10, true],
    ['feast', 0, 10, true],
    ['reef', 2, 9, true],
  ] as const) {
    const game = flyLesson(id, ['spring'], false, 15);
    const crash = new CrashWorld(game);
    try {
      for (let i = 0; i < rounds; i++) {
        untilGold(crash, i);
        crash.action('primary');
        if (i + 1 === spend) boost(crash);
      }
      if (rounds < RINGS.count)
        until(crash, ringAt(rounds) + RINGS.green + 0.05);
      game.wreck = crash.snapshot();
      const bank = game.wreck.show?.bank;
      assert.equal(
        bank?.state,
        rounds >= RINGS.count - 1 ? 'banked' : 'live',
        id,
      );
      assert.equal(
        bank?.boosts?.length ?? 0,
        Number(!!spend) +
          Number(rounds >= RINGS.interval) +
          Number(rounds >= RINGS.count - 1),
        id,
      );
      const card = stampProgress(stampCard(id, 'crash'), game);
      assert.equal(card.done, win, [id, spend, rounds, card.label].join(' '));
    } finally {
      crash.dispose();
    }
  }
});

void test('the active catalogue teaches BOOST and old invitations keep their own controls', () => {
  for (const { id: world } of WORLDS) {
    const { crash } = FEATS[world];
    const card = stampCard(world, 'crash');
    assert.equal(card.task, crash.task, world);
    assert.equal(card.hint, crash.hint, world);
    assert.match(crash.hint, /BOOST/, world);
    assert.doesNotMatch(
      crash.hint,
      /\b(calls?|ability|kicks?|stomp|bank)\b/i,
      world,
    );
    const old = stageStamp({
      mode: 'daily',
      world,
      stage: 1,
      contentVersion: 7,
    });
    assert.doesNotMatch(old.task + ' ' + old.hint, /boost/i, world);
  }
});

void test('Late checkout explains a missed boost window after two correct gold bounces', async () => {
  await initPhysics();
  const game = flyLesson('afterlife', ['spring'], false, 15);
  const crash = new CrashWorld(game);
  try {
    for (let i = 0; i < 3; i++) {
      untilGold(crash, i);
      crash.action('primary');
    }
    game.wreck = crash.snapshot();
    assert.equal(game.wreck.show?.perfect, 3);
    const receipt = stampProgress(stampCard('afterlife', 'crash'), game);
    assert.equal(receipt.done, false);
    assert.match(receipt.label, /boost/i);
  } finally {
    crash.dispose();
  }
});

void test('spending can end a streak, waiting holds both the streak and the boost choice', async () => {
  await initPhysics();
  for (const [id, hits, spend, skip, expected] of [
    ['clock', 0, false, 1, '0/5 bounces'],
    ['clock', 1, true, 0, 'Streak missed'],
    ['clock', 5, false, 0, '5/6 streak'],
    ['moon', 3, true, 3, '3/4 bounces'],
    ['moon', 3, true, 4, '3/4 bounces'],
    ['afterlife', 2, false, 1, 'BOOST now'],
  ] as const) {
    const game = flyLesson(id, ['spring'], false, 15);
    const crash = new CrashWorld(game);
    try {
      for (let i = 0; i < hits; i++) {
        untilGold(crash, i);
        crash.action('primary');
      }
      if (spend) boost(crash);
      if (skip) until(crash, ringAt(hits + skip - 1) + 0.49);
      game.wreck = crash.snapshot();
      const receipt = stampProgress(stampCard(id, 'crash'), game);
      assert.equal(receipt.done, false, id);
      assert.equal(receipt.label, expected, id);
    } finally {
      crash.dispose();
    }
  }
});
