import test from 'node:test';
import assert from 'node:assert/strict';
import { beginAttempt, newRun, nextStage } from '../lib/game/run';
import { checkpoint, savedRun } from '../lib/game/session/checkpoints';
import { readSave, type SaveData } from '../lib/game/storage';
import { earnedTour } from './support/earned-tour';
import { menu } from './support/menu';

function restore(save: SaveData) {
  return readSave({ getItem: () => JSON.stringify(save) });
}

void test('New tour leaves the seventeenth Grand Tour pit stop resumable until confirmed', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.save.run = earnedTour(17);
  game.save = restore(game.save);
  const before = JSON.stringify(game.save);
  const atRisk = game.startRun('tour');
  assert.equal(game.screen, 'home');
  const beforeConfirmation = game.run;
  assert.equal(beforeConfirmation, null);
  assert.equal(JSON.stringify(game.save), before);
  assert.equal(atRisk?.history.length, 17);
  assert.equal(atRisk?.score, 153000);
  await game.resumeRun();
  assert.equal(game.screen, 'pitstop');
  assert.equal(game.run?.stage, 16);
  assert.equal(game.run?.score, 153000);
  assert.equal(game.graphics, undefined);
});

void test('retiring a parked first reward clears only the selected personal tour', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  const friend = earnedTour(2);
  friend.target = 0;
  checkpoint(game.save, earnedTour(1, 'classic'));
  checkpoint(game.save, newRun('daily', undefined, true, '2026-12-15'));
  checkpoint(game.save, friend);
  const previous = restore(game.save);
  const held = game.startRun('tour');
  assert.equal(game.screen, 'home');
  assert.equal(held?.score, 9000);
  assert.equal(held?.stage, 0);
  assert.equal(held?.status, 'pitstop');
  game.startRun('tour', 'grand', held);
  assert.equal(game.screen, 'briefing');
  assert.equal(game.run?.campaign, 'grand');
  assert.equal(game.run?.stage, 0);
  assert.equal(game.run?.score, 0);
  const fresh = game.run;
  game.home();
  game.startRun('tour', 'classic', held);
  assert.equal(game.screen, 'home');
  assert.equal(game.run, fresh, 'confirmation must only be spent once');
  const after = restore(game.save);
  assert.deepEqual(savedRun(after, 'daily'), savedRun(previous, 'daily'));
  assert.deepEqual(after.linked, previous.linked);
  assert.equal(savedRun(after, 'tour')?.history.length, 0);
});

void test('a stale confirmation cannot retire a different checkpoint even at the same seed', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.save.run = earnedTour(7);
  const older = game.startRun('tour');
  const newer = earnedTour(8);
  game.save.run = newer;
  game.startRun('tour', undefined, older);
  assert.equal(game.screen, 'home');
  assert.equal(game.save.run, newer);
  assert.equal(game.save.run.history.length, 8);
});

void test('opening a tour or abandoning an unscored first run needs no warning', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  game.startRun('tour', 'grand');
  assert.equal(game.screen, 'briefing');
  game.home();
  game.startRun('tour', 'classic');
  assert.equal(game.run?.campaign, 'classic');
  const unscored = newRun('tour', 7);
  beginAttempt(unscored);
  game.home();
  checkpoint(game.save, unscored);
  game.startRun('tour', 'grand');
  assert.equal(game.screen, 'briefing');
  assert.equal(game.run?.campaign, 'grand');
  assert.equal(game.run?.attempt, 0);
});

void test('Quick play and linked rematches neither prompt for nor replace the personal tour', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  const progress = earnedTour(5);
  progress.rewardTaken = true;
  assert.equal(nextStage(progress), true);
  checkpoint(game.save, progress);
  const protectedRun = game.startRun('tour');
  assert.equal(protectedRun?.stage, 5);
  game.startRun('quick');
  assert.equal(game.run?.mode, 'quick');
  game.startRun('tour', undefined, protectedRun);
  assert.equal(game.run?.mode, 'quick', 'late confirmation during Quick play');
  const challenge = newRun('tour', 7, true);
  challenge.target = 0;
  challenge.status = 'won';
  game.screen = 'results';
  game.run = challenge;
  await game.again();
  assert.equal(game.screen, 'briefing');
  assert.equal(game.run?.target, 0);
  assert.equal(game.run?.seed, 7);
  assert.deepEqual(savedRun(game.save, 'tour'), progress);
});

void test('an old Daily that migrated to a local tour keeps its earned rewards too', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  const old = earnedTour(1, 'classic');
  old.mode = 'daily';
  old.contentVersion = 6;
  game.save.run = old;
  game.save = restore(game.save);
  const retained = game.startRun('tour');
  assert.equal(retained?.updatedDaily, true);
  assert.equal(game.screen, 'home');
  assert.equal(savedRun(game.save, 'tour')?.score, 9000);
});

void test('Play again starts immediately once the completed tour has left the save', async (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  const finished = earnedTour(9, 'classic');
  assert.equal(finished.status, 'won');
  finished.updatedDaily = true;
  game.save.run = earnedTour(8, 'classic');
  game.run = finished;
  game.screen = 'results';
  game.persist();
  await game.again();
  assert.equal(game.screen, 'briefing');
  assert.equal(game.run?.stage, 0);
  assert.equal(savedRun(game.save, 'tour')?.attempt, 0);
});
