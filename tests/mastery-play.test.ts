import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RHYTHM,
  reboundAt,
  STOMP_READY,
} from '../lib/game/catalogue/crash-show';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { spendKicks, until } from './support/encore';
import { RINGS } from '../lib/game/catalogue/encores/banking';
import {
  STAMP_REWARDS,
  stageStamp,
  stampCard,
  stampProgress,
} from '../lib/game/catalogue/mastery';
import { WORLDS } from '../lib/game/content';
import { applyCrashFrame, createClock } from '../lib/game/simulation';
import { defaultSave, finishRound, readSave } from '../lib/game/storage';
import { takeoff, flyLesson, flyLoose } from './support/mastery';
import { kinds, outing, stamps } from './support/stamp-books';

void test('all 24 lessons can catch a boss guest and earn the aerial stamp at phone cadence, with one wing or a heavy jetpack', () => {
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

void test('alternating slow or frantic thumbs earn each flight card through wipeouts without aiming at guests', () => {
  for (const { id } of WORLDS) {
    for (const hz of [15, 60]) {
      let bails = 0;
      for (const one of [false, true]) {
        for (const gap of [3, 5, 7]) {
          const game = flyLoose(id, hz, one, gap);
          const hint = stampProgress(stampCard(id, 'boss'), game);
          const label = [id, hz, gap, one, hint.label].join(' ');
          assert.equal(game.phase, 'landing', label);
          assert.equal(game.flaps, 0, label);
          assert.equal(hint.flight, true, label);
          assert.equal(hint.crash, false, label);
          if (game.routine?.elements.at(-1)?.clean === false) bails++;
        }
      }
      assert.ok(bails > 0, id + ' must include a botched last trick');
    }
  }
});

void test('one thumb alternating pads every five phone frames earns all 72 stamps and keeps the hats after reload', async () => {
  await initPhysics();
  let save = defaultSave();
  for (const { id } of WORLDS) {
    const game = flyLoose(id, 15, true, 5);
    const crash = new CrashWorld(game);
    try {
      // The mountain and final shoe can take 22 crash seconds to settle.
      for (let tap = 0; tap < 22 * 3 && game.phase === 'landing'; tap++) {
        until(crash, (tap * 5) / 15);
        crash.action(tap % 2 === 0 ? 'primary' : 'secondary');
        applyCrashFrame(game, crash.snapshot());
      }
      assert.equal(game.phase, 'results', id);
      const show = game.wreck?.show;
      assert.equal(show?.bounces, RINGS.count, id);
      assert.ok((show?.bank?.boosts?.length ?? 0) > 1, id);
      // Grade the same real receipts against all three contracts.
      for (const kind of kinds) {
        const { run } = outing(id, kind);
        save = finishRound(save, { ...game, boss: kind === 'boss' }, run);
        assert.equal(save.stamps.at(-1), id + ':' + kind, id);
      }
    } finally {
      crash.dispose();
    }
  }
  const loaded = readSave({ getItem: () => JSON.stringify(save) });
  assert.deepEqual(loaded.stamps, stamps);
  for (const { id } of STAMP_REWARDS)
    assert.equal(loaded.hats.includes(id), true, id);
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
        assert.equal(
          stampProgress(card, game).done,
          true,
          'a stomp is optional',
        );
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

void test('legacy invitations credit a mistimed extra kick and calls even when the old rings award zero rebounds', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    const game = flyLesson(id, ['spring'], false, 15);
    game.contentVersion = 7;
    const card = stageStamp({
      mode: 'daily',
      stage: 1,
      world: id,
      contentVersion: 7,
    });
    const crash = new CrashWorld(game);
    try {
      spendKicks(crash);
      crash.action('secondary');
      until(crash, 1.4);
      crash.action('primary');
      for (const time of [1.6, 2.9, 4.2]) {
        until(crash, time);
        crash.action('secondary');
      }
      game.wreck = crash.snapshot();
      assert.equal(game.wreck.show?.lastTap?.grade, 'early', id);
      assert.equal(game.wreck.show?.bounces, 0, id);
      assert.equal(game.wreck.show?.perfect, 0, id);
      const receipt = stampProgress(card, game);
      assert.equal(receipt.done, true, id + ' ' + receipt.label);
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
