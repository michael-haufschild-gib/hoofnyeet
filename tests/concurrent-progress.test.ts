import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  beginAttempt,
  newRun,
  settleAttempt,
  tourRecordKey,
} from '../lib/game/run';
import { GameRenderer } from '../lib/game/renderer';
import { CONTENT_VERSION } from '../lib/game/content';
import { savedRun } from '../lib/game/session/checkpoints';
import {
  checkpointMiss,
  completeRound,
} from '../lib/game/session/session-progress';
import { finishRound, STORAGE_KEY } from '../lib/game/storage';
import { earnedTour } from './support/earned-tour';
import { pair } from './support/save-tabs';

void test('a suspended Quick play tab cannot wipe a newly earned seventeen-event tour', (t) => {
  const { first, tab, reload } = pair(t);
  const stale = tab().game;
  first.persist(earnedTour(17));
  stale.startRun('quick');
  stale.setPreference('effects', false);
  stale.home();
  const restored = reload();
  assert.equal(restored.effects, false);
  assert.equal(savedRun(restored, 'tour')?.score, 153000);
  assert.equal(savedRun(tab().game.save, 'tour')?.history.length, 17);
});

void test('independent Daily and friend writes merge with the same personal tour in any active slot', (t) => {
  const { first, tab, reload } = pair(t);
  const dailyTab = tab().game;
  const linkedTab = tab().game;
  first.persist(earnedTour(3));
  const daily = newRun('daily', undefined, true, '2026-12-15');
  dailyTab.persist(daily);
  const linked = earnedTour(2);
  linked.target = 0;
  linkedTab.persist(linked);
  const restored = reload();
  assert.equal(savedRun(restored, 'tour')?.score, 27000);
  assert.equal(savedRun(restored, 'daily')?.dailyDate, '2026-12-15');
  assert.equal(restored.linked?.score, 18000);
  assert.equal(restored.linked?.target, 0);
  first.persist(earnedTour(4));
  assert.equal(reload().run?.score, 36000);
  assert.equal(reload().parked?.mode, 'daily');
  assert.equal(reload().linked?.target, 0);
});

void test('a late retirement approval cannot erase newer progress, while explicit retirement stays final', (t) => {
  const { first, tab, reload } = pair(t);
  const other = tab().game;
  first.run = earnedTour(3);
  first.persist();
  const pending = other.startRun('tour');
  assert.equal(pending?.score, 27000);
  first.run = earnedTour(4);
  first.persist();
  other.startRun('tour', 'classic', pending);
  assert.equal(other.screen, 'home');
  assert.equal(reload().run?.score, 36000);
  const reviewed = other.startRun('tour');
  assert.equal(reviewed?.score, 36000);
  other.startRun('tour', 'classic', reviewed);
  const reset = reload().run;
  assert.equal(reset?.score, 0);
  assert.equal(reset?.campaign, 'classic');
  first.home();
  first.setPreference('gentle', true);
  assert.deepEqual(reload().run, reset);
  assert.equal(savedRun(first.save, 'tour')?.score, 0);
});

void test('two competing pit stops keep the first equipment choice until the other tab resumes it', async (t) => {
  const { first, tab, reload } = pair(t);
  first.persist(earnedTour(1, 'classic'));
  const other = tab().game;
  await first.resumeRun();
  await other.resumeRun();
  const a = first.run?.offers[0],
    b = other.run?.offers[1];
  if (!a || !b) assert.fail('Missing real pit stop offers');
  assert.equal(first.choose(a), true);
  const equipped = reload().run;
  if (!equipped) assert.fail('The selected equipment was not saved');
  assert.equal(equipped.rewardTaken, true);
  other.choose(b);
  other.home();
  assert.deepEqual(reload().run, equipped);
  await other.resumeRun();
  assert.deepEqual(other.run?.passives, equipped.passives);
  assert.equal(other.run?.ability, equipped.ability);
  await other.next();
  assert.equal(reload().run?.stage, 1);
});

void test('finishing a tour in one tab prevents a stale pit stop from resurrecting it', async (t) => {
  const { first, tab, reload } = pair(t);
  first.persist(earnedTour(8, 'classic'));
  const survivor = tab().game;
  await survivor.resumeRun();
  first.persist(earnedTour(9, 'classic'));
  survivor.home();
  survivor.setPreference('reduced', true);
  assert.equal(savedRun(reload(), 'tour'), null);
  assert.equal(savedRun(survivor.save, 'tour'), null);
});

void test('independent finished rounds keep both arrivals, higher records and the union of awards', (t) => {
  const { first, tab, reload } = pair(t);
  const second = tab().game;
  const key = tourRecordKey(newRun('tour', 153));
  if (!key) assert.fail('A standard tour needs a record key');
  const daily = 'v' + CONTENT_VERSION + ':2026-12-15';
  Object.assign(first.state, {
    distance: 510,
    style: 101,
    havoc: 320,
    landing: 'cartwheel',
    launched: true,
  });
  first.save = finishRound(first.save, first.state);
  first.save.wins++;
  first.save.daily[daily] = 59873;
  first.save.tourBests[key] = 93800;
  first.persist();
  Object.assign(second.state, {
    distance: 130,
    style: 1900,
    havoc: 1000,
    landing: 'mud',
    launched: true,
  });
  second.save = finishRound(second.save, second.state);
  second.save.daily[daily] = 1700;
  second.save.tourBests[key] = 95000;
  second.persist();
  const restored = reload();
  assert.equal(restored.rounds, 2);
  assert.equal(restored.wins, 1);
  assert.deepEqual(
    restored.last.map((row) => row.distance),
    [130, 510],
  );
  assert.deepEqual(
    [restored.best, restored.bestStyle, restored.bestHavoc],
    [510, 1900, 1000],
  );
  assert.equal(restored.daily[daily], 59873);
  assert.equal(restored.tourBests[key], 95000);
  assert.ok(restored.hats.includes('space') && restored.hats.includes('brain'));
  assert.deepEqual([...restored.landings].sort(), ['cartwheel', 'mud']);
  first.setPreference('effects', false);
  assert.equal(
    reload().rounds,
    2,
    'a later refresh must not count either twice',
  );
});

void test('an unreadable store never gets overwritten by stale settings from a blocked tab', (t) => {
  const { first, tab, reload, store } = pair(t);
  const other = tab().game;
  first.persist(earnedTour(2));
  store.readable = false;
  other.setPreference('reduced', true);
  assert.equal(other.save.reduced, true);
  store.readable = true;
  assert.equal(reload().run?.score, 18000);
  other.setPreference('gentle', true);
  assert.equal(reload().run?.score, 18000);
  assert.equal(reload().reduced, true);
});

void test('a storage event refreshes Resume on an idle title without starting the renderer', (t) => {
  const { first, tab } = pair(t);
  const { game, win, screens } = tab();
  const updates = screens.length;
  first.persist(earnedTour(3));
  const tell = () =>
    win.dispatchEvent(
      Object.assign(new Event('storage'), { key: STORAGE_KEY }),
    );
  tell();
  assert.equal(screens.length, updates + 1);
  assert.equal(screens.at(-1)?.save.run?.score, 27000);
  assert.equal(game.screen, 'home');
  assert.equal(game.graphics, undefined);
  tell();
  assert.equal(
    screens.length,
    updates + 1,
    'duplicate notifications need no second render',
  );
});

void test('legacy writers lowering an existing record cannot erase the best visible in another tab', (t) => {
  const { first, tab, reload } = pair(t);
  const daily = `v${CONTENT_VERSION}:2026-12-15`;
  first.save.daily[daily] = 49000;
  first.persist();
  const other = tab().game;
  first.save.daily[daily] = 1700;
  first.persist();
  other.setPreference('music', false);
  assert.equal(reload().daily[daily], 49000);
});

void test('clearing site data while the second tab is in a pit stop retires that checkpoint', async (t) => {
  const { first, tab, reload, store } = pair(t);
  first.persist(earnedTour(17));
  const other = tab().game;
  await other.resumeRun();
  store.clear();
  other.home();
  assert.equal(reload().run, null);
  assert.equal(other.save.run, null);
});

async function twoBriefings(t: TestContext) {
  const { first, tab, reload } = pair(t);
  first.startRun('tour');
  const other = tab().game;
  await other.resumeRun();
  return { first, other, reload };
}

void test('an old briefing explains the stale checkpoint before installing any new course assets', async (t) => {
  const { first, other, reload } = await twoBriefings(t);
  const prepare = t.mock.method(other, 'prepareRenderer', () => {
    throw Error('Reached renderer');
  });
  first.persist(earnedTour(4));
  await other.launch();
  assert.match(other.error, /another tab/i);
  assert.equal(other.preparation, null);
  assert.equal(prepare.mock.callCount(), 0);
  assert.equal(reload().run?.score, 36000);
});

void test('a checkpoint change during course preparation cancels launch without spending a try', async (t) => {
  const { first, other, reload } = await twoBriefings(t);
  class Decoded {
    decode() {
      return Promise.resolve();
    }
  }
  Object.assign(globalThis, { Image: Decoded });
  const renderer = new GameRenderer(document.createElement('canvas'), 1);
  const drawing = Promise.withResolvers<GameRenderer>();
  t.mock.method(renderer, 'prepareLevel', async () => {});
  t.mock.method(other, 'prepareRenderer', () => drawing.promise);
  t.mock.method(other, 'preparePhysics', async () => {});
  t.mock.method(other.audio, 'prepareLevel', async () => {});
  const launch = other.launch();
  first.persist(earnedTour(4));
  drawing.resolve(renderer);
  await launch;
  assert.equal(other.run?.attempt, 0);
  assert.equal(other.ready, true);
  assert.equal(other.preparation, null);
  assert.match(other.error, /another tab/i);
  assert.equal(reload().run?.score, 36000);
});

function dailyStop() {
  const daily = newRun('daily', undefined, true, '2026-12-15');
  const result = earnedTour(1, 'classic').result;
  if (!result) assert.fail('An earned event has no result');
  beginAttempt(daily);
  settleAttempt(daily, result, daily.pool);
  return daily;
}

void test('a stale Play again cannot replace a new Daily that already won a leg', async (t) => {
  const { first, tab, reload } = pair(t);
  const other = tab().game;
  other.run = newRun('daily', undefined, true, '2026-12-15');
  other.run.status = 'lost';
  other.screen = 'results';
  first.persist(dailyStop());
  const newer = reload().run;
  assert.equal(newer?.mode, 'daily');
  assert.equal(newer?.score, 9000);
  await other.again();
  assert.deepEqual(reload().run, newer);
  assert.match(other.error, /another tab/i);
});

void test('a suspended title must see a new Daily before it can restart that course', (t) => {
  const { first, tab, reload } = pair(t);
  const title = tab().game;
  first.persist(dailyStop());
  title.startRun('daily');
  assert.equal(title.screen, 'home');
  assert.equal(savedRun(title.save, 'daily')?.score, 9000);
  assert.equal(reload().run?.score, 9000);
  title.startRun('daily');
  assert.equal(title.screen, 'briefing');
  assert.equal(reload().run?.score, 0);
});

void test('an unrelated Daily update keeps the approved personal retirement tied to its tour', (t) => {
  const { first, tab, reload } = pair(t);
  first.persist(earnedTour(16));
  const title = tab().game;
  const reviewed = title.startRun('tour');
  first.persist(dailyStop());
  title.startRun('tour', 'classic', reviewed);
  assert.equal(title.screen, 'briefing');
  assert.equal(reload().run?.score, 0);
  assert.equal(reload().parked?.score, 9000);
});

void test('a displaced miss still banks its wreck and cannot overwrite the newer pit stop', (t) => {
  const { first, tab, reload } = pair(t);
  first.run = newRun('tour', 714);
  beginAttempt(first.run);
  first.screen = 'game';
  first.attemptAppearance = {
    hat: 'helmet',
    ponyId: 'buttercup',
    gentle: false,
    reduced: false,
  };
  first.persist(first.run);
  tab().game.persist(earnedTour(5));
  first.state.failed = true;
  checkpointMiss(first);
  assert.equal(reload().run?.score, 45000);
  first.state.havoc = 653;
  first.state.phase = 'results';
  completeRound(first);
  assert.equal(reload().rounds, 1);
  assert.equal(reload().bestHavoc, 653);
  assert.equal(reload().run?.score, 45000);
});
