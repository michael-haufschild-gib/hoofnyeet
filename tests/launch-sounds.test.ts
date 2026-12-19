import assert from 'node:assert/strict';
import test from 'node:test';
import { eventAudio, levelAudio } from '../lib/game/catalogue/audio-assets';
import { RELICS } from '../lib/game/content';
import { MOVES } from '../lib/game/equipment/second';
import { act, createGame, startGame, stepGame } from '../lib/game/simulation';
import { studio } from './support/studio';

const bill = { opening: 'bubbles', apex: 'rally', finale: 'surgery' } as const;

function launchSounds() {
  const s = createGame();
  startGame(s);
  s.contentVersion = 10;
  s.reactive = true;
  s.bill = bill;
  while (s.phase === 'countdown') stepGame(s);
  act(s, 'primary');
  act(s, 'secondary');
  act(s, 'primary');
  act(s, 'secondary');
  while (s.phase === 'approach' || s.phase === 'compression') stepGame(s);
  assert.equal(s.phase, 'flight');
  return new Set(s.events.flatMap((e) => eventAudio(e)));
}

void test('countdown, Run, Jump, both vaults and the bounce own the six cold slots', async (t) => {
  const { audio, tracks } = await studio();
  t.after(() => audio.dispose());
  const ready = audio.prepareLevel('farm', false, undefined, undefined, bill, {
    mode: 'quick',
    equipment: ['honk'],
  });
  const first = tracks.slice();
  await ready;
  const opening = launchSounds();
  assert.equal(opening.size, 6);
  assert.deepEqual(new Set(first), opening);
  assert.ok(tracks.includes('wet-baler') && tracks.includes('tissue-stretch'));
});

void test('the long Quick recording starts alongside later effects as the first slot frees', async (t) => {
  const { audio, tracks } = await studio();
  t.after(() => audio.dispose());
  await audio.prepareLevel('candy', false, undefined, undefined, bill, {
    mode: 'quick',
    equipment: ['spring'],
  });
  assert.equal(tracks.indexOf('candy'), 6);
});

void test('unmuting effects puts the same attacks ahead of the late crash cast', async (t) => {
  const { audio, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = audio.effects = false;
  await audio.prepareLevel('reef', false, undefined, undefined, bill, {
    mode: 'quick',
    equipment: ['honk'],
  });
  assert.equal(tracks.length, 0);
  const s = createGame();
  startGame(s);
  s.world = 'reef';
  s.contentVersion = 10;
  audio.effects = true;
  audio.tick(s);
  assert.deepEqual(new Set(tracks.slice(0, 6)), launchSounds());
});

void test('every active relic has its first airborne move ready before the crossover cast arrives', () => {
  for (const { id, ability } of RELICS) {
    if (!ability) continue;
    const state = createGame();
    Object.assign(state, {
      phase: 'flight',
      launched: true,
      reactive: true,
      contentVersion: 10,
      ability,
    });
    act(state, 'secondary');
    const cue = MOVES[ability].cue;
    assert.ok(
      state.events.some((event) => event.sound === cue),
      id,
    );
    const ready = levelAudio(
      'farm',
      false,
      { mode: 'quick', equipment: [id] },
      bill,
    );
    assert.ok(ready.includes(cue), id + ' needs ' + cue);
  }
});

void test('Tour and Daily keep the visiting cast ready but skip powers nobody can play', () => {
  for (const mode of ['tour', 'daily'] as const) {
    const first = levelAudio(
      'farm',
      false,
      { mode, equipment: ['spring'] },
      bill,
    );
    const second = levelAudio(
      'farm',
      false,
      { mode, equipment: ['piano', 'ghostly', 'dynamite'] },
      bill,
    );
    for (const id of [
      'gas-spring',
      'retina-zap',
      'organ-applause',
      'eject',
      'blackhole',
    ] as const) {
      assert.ok(first.includes(id) && second.includes(id), id);
    }
    for (const id of ['nuclear', 'haunted-encore'] as const) {
      assert.equal(first.includes(id), false, id);
      assert.equal(second.includes(id), true, id);
    }
    assert.equal(first.includes('rebound'), true);
    assert.equal(second.includes('rebound'), false);
    assert.equal(first.includes('last-straw'), false);
  }
});

void test('only a fixed Spring can release a rebound, but any kit can bounce or hit a spring prop', () => {
  for (const { id, ability } of RELICS) {
    if (!ability) continue;
    const files = levelAudio(
      'farm',
      false,
      { mode: 'quick', equipment: [id] },
      bill,
    );
    assert.equal(files.includes('rebound'), ability === 'spring', id);
    assert.ok(files.includes('boing'), id);
  }
  assert.ok(levelAudio('farm', false).includes('rebound'));
});

void test('only the wind-fed bean fart loads ignition, before crash sounds', () => {
  for (const mode of ['quick', 'tour', 'daily'] as const) {
    for (const equipment of [
      [],
      ['beans'],
      ['tailwind'],
      ['beans', 'tailwind'],
    ]) {
      const files = levelAudio('candy', false, { mode, equipment }, bill);
      const flame = files.indexOf('gore-ignite');
      assert.equal(
        flame >= 0,
        equipment.length === 2,
        mode + ' ' + equipment.join(' '),
      );
      assert.ok(flame < files.indexOf('bone-pop'));
    }
  }
});

void test('all prepared air moves and both propulsion voices precede the impact bank', () => {
  const files = levelAudio('farm', false);
  const impact = files.indexOf('hide-scrape');
  const cues = [
    ...Object.values(MOVES).map((move) => move.cue),
    'squish',
    'flap',
    'flip',
    'ring',
    'wind',
    'motorboat',
    'rattle-brain',
  ] as const;
  for (const cue of cues) {
    const slot = files.indexOf(cue);
    assert.ok(slot >= 0 && slot < impact, cue);
  }
});
