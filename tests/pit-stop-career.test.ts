import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UpgradesPanel } from '../app/panels/browse-panels';
import { words } from './support/scorecard';
import { GATE, passGate } from '../lib/game/catalogue/crew';
import { RELICS, synergies } from '../lib/game/content';
import { completeRound } from '../lib/game/session/session-progress';
import { pair } from './support/save-tabs';
import { beginAttempt, newRun, offers } from '../lib/game/run';
import { createGame, startGame, stepGame, TRACK } from '../lib/game/simulation';
import {
  defaultSave,
  finishRound,
  readSave,
  STORAGE_KEY,
  writeSave,
  type SaveData,
} from '../lib/game/storage';

function roundTrip(save: SaveData) {
  const values = new Map<string, string>();
  assert.equal(
    writeSave(save, {
      setItem: (key, value) => {
        values.set(key, value);
      },
    }),
    true,
  );
  assert.deepEqual([...values.keys()], [STORAGE_KEY]);
  return readSave({ getItem: (key) => values.get(key) ?? null });
}

function launch(catchFriend = false) {
  const game = createGame();
  game.phase = 'compression';
  game.phaseTime = TRACK.compressionTime;
  game.x = TRACK.trampoline;
  stepGame(game);
  const crew = game.crew;
  if (!crew) assert.fail('A real launch should start recruitment');
  if (catchFriend) game.crew = passGate(crew, GATE.first, true, 0.5);
  return game;
}

void test('missing the trampoline grants one consolation retry relic across reloads', () => {
  const game = createGame();
  startGame(game);
  for (let tick = 0; tick < 2400 && !game.failed; tick++) stepGame(game);
  assert.equal(game.failed, true);
  assert.equal(game.launched, false);
  const starter = defaultSave();
  let save = roundTrip(finishRound(starter, game));
  assert.equal(starter.unlocked.length, 13);
  assert.deepEqual(save.unlocked, [...starter.unlocked, 'lucky']);
  for (let attempt = 1; attempt < 12; attempt++)
    save = roundTrip(finishRound(save, game));
  assert.equal(save.rounds, 12);
  assert.deepEqual(save.unlocked, [...starter.unlocked, 'lucky']);
  assert.deepEqual(finishRound(save, launch()).unlocked, [
    ...save.unlocked,
    'piano',
  ]);
});

void test('launches unlock one new toy and crew participation unlocks a second', () => {
  const starter = defaultSave();
  assert.deepEqual(
    finishRound(starter, createGame()).unlocked,
    starter.unlocked,
  );
  const regular = finishRound(starter, launch());
  assert.deepEqual(regular.unlocked, [...starter.unlocked, 'piano']);
  const extra = finishRound(starter, launch(true));
  assert.deepEqual(extra.unlocked, [...regular.unlocked, 'acrobat']);
  assert.equal(
    synergies(extra.unlocked).length,
    synergies(starter.unlocked).length + 3,
  );
  assert.deepEqual(starter.unlocked, defaultSave().unlocked);
});

void test('a full collection takes 24 launches with crew, 47 without', () => {
  const catalogue = new Set(RELICS.map((r) => r.id));
  for (const catches of [false, true]) {
    let save = defaultSave();
    const gain = catches ? 2 : 1;
    const rounds = Math.ceil((catalogue.size - save.unlocked.length) / gain);
    assert.equal(rounds, catches ? 24 : 47);
    for (let tick = 0; tick < rounds; tick++) {
      const count = save.unlocked.length;
      assert.equal(
        save.unlocked.includes('carbon'),
        false,
        'save the last combo for the finale',
      );
      save = finishRound(save, launch(catches));
      assert.equal(
        save.unlocked.length,
        Math.min(count + gain, catalogue.size),
      );
    }
    assert.deepEqual(new Set(roundTrip(save).unlocked), catalogue);
    assert.deepEqual(finishRound(save, launch(true)).unlocked, save.unlocked);
  }
});

void test('old saves skip owned relics without expanding the current seeded tour', () => {
  const starter = defaultSave();
  starter.unlocked.push('piano', 'blackhole', 'eyes');
  starter.rounds = 80;
  const run = newRun('tour', 71);
  run.pool = [...starter.unlocked];
  starter.run = run;
  const expected = offers(run, starter.unlocked);
  const next = roundTrip(finishRound(starter, launch(true)));
  assert.equal(next.unlocked.length, starter.unlocked.length + 2);
  assert.equal(
    starter.unlocked.every((id) => next.unlocked.includes(id)),
    true,
  );
  assert.equal(next.unlocked.includes('acrobat'), true);
  if (!next.run) assert.fail('The saved tour should remain resumable');
  assert.deepEqual(next.run.pool, starter.unlocked);
  assert.deepEqual(offers(next.run, next.unlocked), expected);
});

void test('results show only this attempt’s new gear after another tab earns a card', (t) => {
  const { first, tab, reload } = pair(t);
  const { game, screens } = tab();
  const run = newRun('tour', 71);
  const starter = [...game.save.unlocked];
  run.pool = [...starter];
  game.run = run;
  assert.equal(beginAttempt(run), true);
  first.save = finishRound(first.save, launch());
  first.persist();
  game.screen = 'game';
  game.state = launch(true);
  game.state.phase = 'results';
  game.state.distance = 400;
  game.attemptAppearance = { hat: 'helmet', reduced: true, gentle: true };
  completeRound(game);
  game.publish();
  assert.deepEqual(screens.at(-1)?.newGear, ['acrobat', 'cupid']);
  assert.deepEqual(reload().unlocked, [
    ...starter,
    'piano',
    'acrobat',
    'cupid',
  ]);
  assert.deepEqual(run.pool, starter);
  assert.deepEqual(run.offers, offers(run, starter));
  completeRound(game);
  assert.equal(reload().rounds, 2);
  assert.deepEqual(game.newGear, ['acrobat', 'cupid']);
});

void test('Upgrades explains the next launch reward and stops promising more at a full collection', () => {
  const catalogue = (save: SaveData) =>
    words(renderToStaticMarkup(createElement(UpgradesPanel, { save })));
  const save = defaultSave();
  const starter = catalogue(save);
  assert.match(starter, /13 of 60 unlocked/);
  assert.match(starter, /Next launch · Piano subscription/);
  assert.match(starter, /bounce, catch or send a rider/i);
  assert.match(starter, /Miss the jump.*Lucky last hoof/);
  save.unlocked.push('lucky', 'piano', 'cupid');
  const skipped = catalogue(save);
  assert.match(skipped, /16 of 60 unlocked/);
  assert.match(skipped, /Next launch · Gymnastics receipt/);
  assert.doesNotMatch(skipped, /Miss the jump/);
  save.unlocked = RELICS.filter((r) => r.id !== 'carbon').map((r) => r.id);
  const last = catalogue(save);
  assert.match(last, /59 of 60 unlocked/);
  assert.match(last, /Next launch · Copy &amp; Pasteurise/);
  assert.doesNotMatch(last, /bounce, catch or send a rider/i);
  save.unlocked.push('carbon');
  const full = catalogue(save);
  assert.match(full, /60 of 60 unlocked/);
  assert.doesNotMatch(full, /Next launch|Miss the jump|More attempts/);
});
