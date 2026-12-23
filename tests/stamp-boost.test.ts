import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { until, untilGold, tumbleUntil } from './support/encore';
import { FEATS } from '../lib/game/catalogue/stamps/feats';
import { RINGS, ringAt } from '../lib/game/catalogue/encores/banking';
import {
  stageStamp,
  stampChase,
  stampCard,
  stampProgress,
} from '../lib/game/catalogue/mastery';
import { WORLDS, type WorldId } from '../lib/game/content';
import { flyLesson } from './support/mastery';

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
    glue: 2,
    chapel: 2,
    vault: 3,
    radio: team + 1,
    hatchery: 4,
    uranus: 5,
    morgue: 2,
    flume: 1,
    aviary: 3,
    crypt: 2,
    noon: 4,
    nebula: 5,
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
        assert.equal(stampChase(card, game)?.kind, 'boost', id);

        until(crash, crash.elapsed + 0.2);
        game.wreck = crash.snapshot();
        assert.equal(stampProgress(card, game).label, 'BOOST now', id);
        boost(crash);
        game.wreck = crash.snapshot();
      }
      const result = stampProgress(card, game);
      assert.deepEqual(stampChase(card, game), { kind: 'earned' }, id);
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

void test('automatic payouts and split boosts count the same paid bounces even after a premature first boost', async () => {
  await initPhysics();
  for (const [id, spend, rounds, win] of [
    ['afterlife', 1, 2, false],
    ['afterlife', 1, 6, true],
    ['afterlife', 2, 6, true],
    ['afterlife', 3, 6, true],
    ['reef', 0, 2, false],
    ['reef', 2, 3, true],
    ['reef', 0, 6, true],
    ['feast', 0, 6, false],
    ['feast', 1, 6, true],
    ['moon', 3, 4, false],
    ['moon', 3, 6, true],
    ['moon', 4, 6, true],
    ['clock', 0, 5, false],
    ['clock', 1, 6, true],
    ['clock', 0, 6, true],
    ['clock', 0, 10, true],
    ['clock', 1, 10, true],
    ['moon', 3, 10, true],
    ['feast', 0, 10, true],
    ['reef', 2, 9, true],
    ['chapel', 1, 2, false],
    ['chapel', 1, 6, true],
    ['vault', 2, 3, false],
    ['vault', 2, 9, true],
    ['hatchery', 3, 4, false],
    ['hatchery', 4, 5, true],
    ['uranus', 4, 5, false],
    ['uranus', 1, 6, true],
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
          Number(rounds >= RINGS.count),
        id,
      );
      assert.equal(!!bank?.shoe, rounds === RINGS.count - 1, id);
      if (bank?.shoe) assert.equal(bank.shoe.bounces, rounds, id);
      const fired = bank?.boosts?.reduce((sum, b) => sum + b.points, 0) ?? 0;
      assert.equal(fired + (bank?.shoe?.points ?? 0), bank?.paid ?? 0, id);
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
    for (const contentVersion of [7, 8, 9, 10]) {
      for (const stage of [0, 1, 2]) {
        const offer = stageStamp({
          mode: 'tour',
          world,
          stage,
          contentVersion,
        });
        assert.doesNotMatch(
          offer.task + ' ' + offer.hint,
          /clean|ballet|halfway|perfect|gold|stop|first boost|honk on a catch|before (?:impact|bounce)/i,
          offer.id + ' v' + contentVersion,
        );
      }
    }
  }
});

void test('Late checkout still accepts a late boost and never invents a spend on the preceding bounce', async () => {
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
    boost(crash);
    game.wreck = crash.snapshot();
    assert.equal(
      stampProgress(stampCard('afterlife', 'crash'), game).done,
      true,
    );
  } finally {
    crash.dispose();
  }
});

void test('spending early leaves the next bounce and boost choice alive instead of advertising an irreversible miss', async () => {
  await initPhysics();
  for (const [id, hits, spend, skip, expected] of [
    ['clock', 0, false, 1, '0/6 bounces'],
    ['clock', 1, true, 0, '1/6 bounces'],
    ['clock', 5, false, 0, '5/6 bounces'],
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
      if (skip) tumbleUntil(crash, ringAt(hits + skip - 1) + 0.49);
      game.wreck = crash.snapshot();
      const receipt = stampProgress(stampCard(id, 'crash'), game);
      assert.equal(receipt.done, false, id);
      assert.equal(receipt.label, expected, id);
      const chase = stampChase(stampCard(id, 'crash'), game);
      if (expected === 'BOOST now') assert.equal(chase?.kind, 'boost', id);
      else assert.deepEqual(chase, { kind: 'bounce', label: expected }, id);
    } finally {
      crash.dispose();
    }
  }
});
