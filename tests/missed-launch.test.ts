import test from 'node:test';
import assert from 'node:assert/strict';
import { newRun } from '../lib/game/run';
import { savedRun } from '../lib/game/session/checkpoints';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { jumpTarget } from '../lib/game/simulation';
import { arena, reach, miss } from './support/arena';

void test('the first missed frame spends a stamp, and Home or a preference write cannot roll it back', async (t) => {
  const { game, run, reload } = await arena(t);
  await miss(game);
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().run?.settledAttempt, 1);
  assert.equal(game.save.run?.result?.failed, true);
  assert.equal(run.status, 'playing');
  assert.equal(run.result, null);
  assert.equal(game.screen, 'game');
  game.pause(true);
  game.setPreference('reduced', true);
  game.home();
  game.setPreference('gentle', true);
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().rounds, 0);
  await game.resumeRun();
  reach(game, 'runup');
  assert.equal(game.run?.attempt, 2);
  for (let i = 0; i < 720; i++) advanceFrame(game, game.last + 1000 / 60);
  assert.equal(game.state.phase, 'runup');
  assert.equal(reload().run?.insurance, 2);
  game.action('primary');
  // Hitting the solid post without jumping is also a confirmed miss.
  reach(game, 'landing');
  assert.equal(reload().run?.insurance, 1);
  assert.equal(reload().run?.settledAttempt, 2);
});

void test('losing the only policy removes the tour immediately without losing a parked daily', async (t) => {
  const single = newRun('tour', 127, false, undefined, 'uninsured');
  const { game, reload } = await arena(t, single);
  game.save.wins = 2;
  game.save.run = newRun('daily', undefined, true, '2026-12-15');
  await miss(game);
  assert.equal(savedRun(reload(), 'tour'), null);
  game.pause(true);
  game.home();
  await game.resumeRun();
  assert.equal(game.screen, 'home');
  assert.equal(savedRun(game.save, 'tour'), null);
  assert.equal(savedRun(reload(), 'daily')?.dailyDate, '2026-12-15');
});

void test('an archived v7 missed daily remains playable through final havoc and banks one result, one unlock and one loss', async (t) => {
  const daily = newRun(
    'daily',
    undefined,
    false,
    '2026-12-15',
    'standard',
    'classic',
    7,
  );
  const { game, reload } = await arena(t, daily);
  game.save.run = newRun('tour', 89);
  daily.world = 'candy';
  await miss(game);
  const first = game.state.havoc;
  assert.equal(reload().run?.insurance, 2);
  assert.equal(reload().unlocked.includes('lucky'), false);
  game.pause(true);
  game.graphicsLost = true;
  advanceFrame(game, game.last + 100);
  game.graphicsLost = false;
  game.pause(false);
  game.action('primary');
  game.action('secondary');
  assert.equal(game.state.wreck?.kicks, 2);
  assert.equal(game.state.wreck?.abilityReady, false);
  reach(game, 'results');
  advanceFrame(game, game.last + 16);
  const save = reload();
  assert.ok(game.state.havoc > first);
  assert.equal(save.run?.result?.havoc, game.state.havoc);
  assert.equal(save.bestHavoc, game.state.havoc);
  assert.equal(save.rounds, 1);
  assert.deepEqual(
    save.unlocked.filter((id) => id === 'lucky'),
    ['lucky'],
  );
  assert.equal(save.run?.insurance, 2);
  assert.equal(save.run?.dailyDate, '2026-12-15');
  assert.equal(savedRun(save, 'tour')?.seed, 89);
  assert.equal(game.shareRecording().frames.at(-1)?.havoc, game.state.havoc);
});

void test('Lucky absorbs the first friend-link miss before reload without touching either personal slot', async (t) => {
  const friend = newRun('tour', 16);
  friend.target = 0;
  friend.passives = ['lucky'];
  const { game, reload } = await arena(t, friend);
  game.save.run = newRun('tour', 99);
  game.save.parked = newRun('daily', undefined, false, '2026-12-15');
  await miss(game);
  assert.equal(reload().linked?.luckyUsed, true);
  assert.equal(reload().linked?.insurance, 3);
  reach(game, 'results');
  await miss(game);
  game.home();
  const save = reload();
  assert.equal(save.linked?.insurance, 2);
  assert.equal(save.linked?.target, 0);
  assert.equal(save.run?.seed, 99);
  assert.equal(save.parked?.mode, 'daily');
});

void test('failed preparation, a live jump and an undecided landing keep all stamps', async (t) => {
  const { game, prepare, reload } = await arena(t);
  prepare.mock.mockImplementationOnce(async () => {
    throw new Error('Missing artwork');
  });
  await game.launch();
  assert.equal(game.error, 'Missing artwork');
  assert.equal(game.run?.attempt, 0);
  await game.launch();
  reach(game, 'runup');
  game.action('primary');
  for (let i = 0; i < 700 && !jumpTarget(game.state).ready; i++)
    advanceFrame(game, game.last + 1000 / 60);
  game.action('secondary');
  reach(game, 'flight');
  assert.equal(reload().run?.attempt, 1);
  assert.equal(reload().run?.insurance, 3);
  reach(game, 'landing');
  assert.equal(game.state.failed, false);
  game.pause(true);
  game.home();
  assert.equal(reload().run?.insurance, 3);
  assert.equal(reload().run?.result, null);
});

void test('a failed Quick Play cannot consume the saved tour policy', async (t) => {
  const { game, reload } = await arena(t, newRun('quick', 11));
  game.save.run = newRun('tour', 92);
  await miss(game);
  game.home();
  assert.equal(reload().run?.insurance, 3);
  assert.equal(reload().run?.attempt, 0);
});

void test('a v7 last-stamp miss in private browsing stays playable through the loss screen', async (t) => {
  const friend = newRun(
    'tour',
    61,
    false,
    undefined,
    'uninsured',
    'classic',
    7,
  );
  friend.target = 4020;
  const { game } = await arena(t, friend);
  game.storage = undefined;
  game.save.run = newRun('tour', 34);
  await game.launch();
  reach(game, 'runup');
  assert.equal(game.save.linked?.insurance, 1);
  game.action('secondary');
  reach(game, 'landing');
  assert.equal(game.save.linked, null);
  game.action('primary');
  assert.equal(game.state.wreck?.kicks, 2);
  reach(game, 'results');
  assert.equal(friend.status, 'lost');
  assert.equal(friend.insurance, 0);
  assert.equal(friend.result?.failed, true);
  game.home();
  assert.equal(game.save.linked, null);
  assert.equal(game.save.run?.seed, 34);
});

void test('a missed v8 jump has no old kick or call mode and a second press cannot score against the post', async (t) => {
  const { game, reload } = await arena(
    t,
    newRun('daily', undefined, false, '2026-12-15'),
  );
  await miss(game);
  const initial = game.state.wreck;
  assert.equal(initial?.kicks, 0);
  assert.equal(initial?.abilityReady, false);
  assert.equal(initial?.show, undefined);
  assert.equal(initial?.jumpMiss, 'early');
  assert.equal(initial?.havoc, 0);
  const missedAt = game.state.time;
  game.action('primary');
  game.action('secondary');
  reach(game, 'results');
  assert.ok(game.state.time - missedAt < 1.5);
  const strike = game.state.wreck?.show?.stomp?.strike;
  if (!strike) assert.fail('The post gets a shoe too');
  assert.equal(strike.points, 0);
  assert.equal(game.state.havoc, 0);
  const after = reload();
  assert.equal(after.bestHavoc, 0);
  assert.equal(after.run?.insurance, 2);
  assert.equal(after.run?.result?.failed, true);
  assert.ok(after.unlocked.includes('lucky'));
  assert.equal(after.rounds, 1);
  assert.equal(game.shareRecording().frames.at(-1)?.wreck?.jumpMiss, 'early');
});

void test('a late post collision leaves the free shoe on screen', async (t) => {
  const run = newRun('tour', 4029738188);
  run.stage = run.attempt = 2;
  const { game } = await arena(t, run);
  await game.launch();
  reach(game, 'runup');
  game.held.add(game.save.primaryKey);
  game.action('primary');
  reach(game, 'results');
  const w = game.state.wreck;
  const strike = w?.show?.stomp?.strike;
  if (!w || !strike) assert.fail('Expected the shoe');
  assert.equal(w.jumpMiss, 'post');
  assert.equal(w.bodies.find((b) => b.id === w.headId)?.alpha, 0);
  assert.equal(strike.points, 0);
  assert.ok(w.time - strike.at >= 0.2);
  assert.ok(w.time < 1.5);
});
