import assert from 'node:assert/strict';
import test from 'node:test';
import { GATE, passGate } from '../lib/game/catalogue/crew';
import { RELICS, synergies } from '../lib/game/content';
import { newRun, offers } from '../lib/game/run';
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
