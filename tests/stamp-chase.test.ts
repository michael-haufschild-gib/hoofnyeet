import assert from 'node:assert/strict';
import test from 'node:test';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { RINGS, ringAt } from '../lib/game/catalogue/encores/banking';
import {
  stampCard,
  stampChase,
  stampProgress,
} from '../lib/game/catalogue/mastery';
import { STEP } from '../lib/game/game-state';
import { until, untilGold, tumbleUntil } from './support/encore';
import { flyLesson } from './support/mastery';

void test('chasing a stamp never asks for a missed flight, riders that cannot arrive, or one more after the shoe', async (t) => {
  await initPhysics();
  const game = flyLesson('moon', ['spring'], false, 30);
  const crash = new CrashWorld(game);
  t.after(() => crash.dispose());
  const air = stampCard('moon', 'flight');
  const boss = stampCard('moon', 'boss');
  const ground = stampCard('moon', 'crash');
  game.wreck = crash.snapshot();
  const show = game.wreck.show;
  if (!show?.bank || !game.crew)
    assert.fail('Expected a moving horse and passengers');
  assert.equal(stampChase(air, game)?.kind, 'earned');
  assert.deepEqual(stampChase(boss, game), {
    kind: 'bounce',
    label: 'BOUNCE to send riders · 0/3',
  });
  game.crew = { ...game.crew, team: game.crew.team.slice(0, 1) };
  assert.equal(stampChase(air, game), undefined);
  assert.equal(stampChase(boss, game), undefined);
  assert.equal(stampChase(ground, game)?.kind, 'bounce');
  game.wreck.show = { ...show, waiting: [], volunteers: 0 };
  assert.equal(stampChase(ground, game), undefined);
  game.wreck.show = { ...show, bank: { ...show.bank, state: 'banked' } };
  assert.equal(stampChase(ground, game), undefined);
  game.wreck.show = show;
  game.contentVersion = 9;
  assert.equal(stampChase(ground, game), undefined);
});

void test('Supper shows two real launches, including an unspent last bounce paid by the shoe', async (t) => {
  await initPhysics();
  const game = flyLesson('feast', ['spring'], false, 30);
  const crash = new CrashWorld(game);
  t.after(() => crash.dispose());
  const card = stampCard('feast', 'crash');
  const read = () => {
    game.wreck = crash.snapshot();
    return stampChase(card, game);
  };
  for (let i = 0; i < 2; i++) {
    untilGold(crash, i);
    crash.action('primary');
  }
  assert.deepEqual(read(), { kind: 'boost', label: '0/2' });
  until(crash, crash.elapsed + 0.23);
  crash.action('secondary');
  assert.deepEqual(read(), { kind: 'bounce', label: 'Bounce again' });
  untilGold(crash, 2);
  crash.action('primary');
  assert.deepEqual(read(), { kind: 'boost', label: '1/2' });
  until(crash, ringAt(RINGS.count - 1) + 0.6);
  assert.deepEqual(read(), { kind: 'earned' });
  assert.ok(game.wreck?.show?.bank?.shoe);
});

void test('Moon drops the optional send when the last required bounce no longer fits', async (t) => {
  await initPhysics();
  const card = stampCard('moon', 'crash');
  for (const late of [false, true]) {
    // The spring comes to rest under the pile before the deadline.
    // Ride the tongue clear so this tests the last two ticks of the send.
    const game = flyLesson('moon', ['wings', 'frog'], false, 30);
    game.ability = 'frog';
    const crash = new CrashWorld(game);
    t.after(() => crash.dispose());
    const read = () => {
      game.wreck = crash.snapshot();
      return stampChase(card, game);
    };
    for (const at of [0, 2.2]) {
      until(crash, at);
      crash.action('primary');
      until(crash, at + 0.4);
      crash.action('secondary');
    }
    tumbleUntil(crash, 12.85 + (late ? STEP : 0));
    assert.deepEqual(
      read(),
      late
        ? undefined
        : { kind: 'bounce', label: 'BOUNCE to send riders · 2/3' },
    );
    assert.equal(stampProgress(card, game).label, '2/3 sent');
    crash.action('primary');
    assert.equal(read()?.kind, late ? undefined : 'bounce');
    for (let i = 0; i < 50; i++) {
      crash.step(STEP);
      crash.action('primary');
    }
    until(crash, 13.3);
    assert.equal(read()?.kind, late ? undefined : 'earned');
    assert.equal(stampProgress(card, game).done, !late);
  }
});

void test('a volunteer hint includes every rider still ahead of them in the queue', async (t) => {
  await initPhysics();
  const game = flyLesson('gut', ['spring'], false, 30);
  const card = stampCard('gut', 'crash');
  const crash = new CrashWorld(game);
  t.after(() => crash.dispose());
  const count = game.crew?.team.length ?? 0;
  assert.ok(count > 0);
  for (let i = 0; i < count + 2; i++) {
    untilGold(crash, i);
    game.wreck = crash.snapshot();
    const remaining = count + 2 - i;
    const noun = remaining === 1 ? 'a volunteer' : 'both volunteers';
    assert.deepEqual(stampChase(card, game), {
      kind: 'bounce',
      label: 'BOUNCE ×' + remaining + ' for ' + noun,
    });
    crash.action('primary');
  }
  until(crash, 13.3);
  game.wreck = crash.snapshot();
  assert.equal(stampProgress(card, game).done, true);
});

void test('the first Supper spend is actionable even with only one more bounce available', async (t) => {
  await initPhysics();
  // Keep a real tumble moving through to the final boost opportunity.
  const game = flyLesson('feast', ['feather', 'dentures'], false, 30);
  game.ability = 'dentures';
  const card = stampCard('feast', 'crash');
  const crash = new CrashWorld(game);
  t.after(() => crash.dispose());
  crash.action('primary');
  tumbleUntil(crash, 12.9);
  game.wreck = crash.snapshot();
  assert.deepEqual(stampChase(card, game), { kind: 'boost', label: '0/2' });
  crash.action('secondary');
  until(crash, 13.1);
  game.wreck = crash.snapshot();
  assert.deepEqual(stampChase(card, game), {
    kind: 'bounce',
    label: 'BOUNCE to send riders · 1/2',
  });
  crash.action('primary');
  until(crash, 13.3);
  game.wreck = crash.snapshot();
  assert.equal(stampProgress(card, game).done, true);
});
