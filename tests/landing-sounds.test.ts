import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { casting } from '../lib/game/acts/casting';
import { createGame } from '../lib/game/game-state';
import { media, quick, booked } from './support/audio/production';
import { waitingCourse } from './support/waiting-course';

void test('a new Quick loads just the two remaining sound banks after its first frame', async (t) => {
  const { audio, requests, files, buffers } = booked(t);
  audio.music = false;
  const bill = casting(583, 0, 11);
  await audio.prepareLevel(
    'farm',
    false,
    undefined,
    undefined,
    bill,
    quick,
    11,
  );
  const postponed = media.banks.filter(
    ({ fileName }) => !requests.includes('/' + fileName),
  );
  assert.equal(postponed.length, 2);
  assert.deepEqual(
    postponed.map((b) => b.lengths[0]?.[0]),
    ['laugh', 'organ-windup'],
  );
  // Only the 16 long-run cues can wait. Bound each packet so a slower
  // transfer doesn't queue the early laugh behind a lopsided bank.
  for (const bank of postponed) {
    assert.equal(bank.lengths.length, 8);
    assert.ok(bank.source.length < 82 * 1024);
  }
  assert.equal(
    postponed.reduce((sum, b) => sum + b.source.length, 0),
    160_433,
  );
  const waiting = postponed.flatMap(({ lengths }) => lengths.map(([id]) => id));
  assert.ok(waiting.every((id) => !buffers.has(id)));
  for (const id of [
    'flap',
    'boing',
    'hide-scrape',
    'lose',
    'jump',
    'ring',
    'warning',
    'metalcrash',
    'woodbreak',
    'bone-pop',
    'piano',
    'ufo',
    'baler',
    'blood-bag',
  ])
    assert.ok(buffers.has(id), id);
  const state = createGame();
  state.phase = 'countdown';
  state.contentVersion = 11;
  state.paused = true;
  const cold = requests.length;
  audio.tick(state);
  assert.equal(requests.length, cold);
  state.paused = false;
  audio.tick(state);
  for (let i = 0; i < 80 && waiting.some((id) => !buffers.has(id)); i++)
    await nextTurn();
  assert.ok(waiting.every((id) => buffers.has(id)));
  for (const { fileName } of postponed) {
    const key = '/' + fileName;
    assert.ok(files.has(key));
    assert.equal(requests.filter((v) => v === key).length, 1);
  }
  const done = requests.length;
  for (let tick = 0; tick < 60; tick++) audio.tick(state);
  assert.equal(requests.length, done);
});

function holdImpacts(t: Parameters<typeof booked>[0]) {
  const { audio, blocked, buffers, requests } = booked(t);
  audio.music = false;
  const late = media.banks.slice(-2);
  const ids = late.flatMap((b) => b.lengths.map(([id]) => id));
  const start = () =>
    audio.prepareLevel(
      'farm',
      false,
      undefined,
      undefined,
      casting(583, 0, 11),
      quick,
      11,
    );
  const state = createGame();
  state.phase = 'countdown';
  state.contentVersion = 11;
  const play = () => audio.tick(state);
  const release: (() => void)[] = [];
  const cancelled: string[] = [];
  for (const { fileName, source } of late) {
    blocked.set(
      '/' + fileName,
      (signal) =>
        new Promise((resolve) => {
          signal?.addEventListener('abort', () => cancelled.push(fileName));
          release.push(() => resolve(new Response(Uint8Array.from(source))));
        }),
    );
  }
  const landed = () => ids.filter((id) => buffers.has(id));
  const loose = () =>
    requests.filter((path) =>
      ids.some((id) => path.startsWith('/audio/' + id + '.mp3')),
    );
  return { audio, late, ids, start, play, release, cancelled, landed, loose };
}

for (const timing of ['before the opening', 'after audio preparation']) {
  void test(`Home ${timing} leaves unplayed Quick impact banks cold`, async (t) => {
    const { game, gate } = waitingCourse(t);
    const { audio, requests, blocked, buffers } = booked(t);
    game.audio = audio;
    const opening = media.banks[0];
    if (!opening) assert.fail('No opening bank');
    const held = Promise.withResolvers<Response>();
    if (timing === 'before the opening')
      blocked.set('/' + opening.fileName, () => held.promise);
    const preparing = t.mock.method(audio, 'prepareLevel');
    const launch = game.start('farm');
    const load = preparing.mock.calls[0]?.result;
    if (!load) assert.fail('Expected a Quick launch');
    if (timing === 'after audio preparation') await load;
    assert.ok(requests.includes('/' + opening.fileName));
    game.home();
    gate.resolve();
    held.resolve(new Response('discard'));
    await Promise.all([launch, load]);
    await nextTurn();
    assert.equal(game.screen, 'home');
    assert.equal(game.state.phase, 'title');
    for (const bank of media.banks.slice(-2)) {
      assert.equal(requests.includes('/' + bank.fileName), false);
      for (const [id] of bank.lengths) {
        assert.equal(requests.includes('/audio/' + id + '.mp3'), false);
        assert.equal(buffers.has(id), false);
      }
    }
  });
}

void test('a quick return to Home joins both packets, including still-queued samples', async (t) => {
  const { audio, ids, start, play, release, cancelled, landed, loose } =
    holdImpacts(t);
  await start();
  play();
  assert.equal(release.length, 2);
  audio.reset();
  audio.tick(createGame());
  await start();
  play();
  assert.equal(
    release.length,
    2,
    'an immediate retry must not start the same bank again',
  );
  assert.deepEqual(cancelled, []);
  assert.deepEqual(loose(), []);
  assert.deepEqual(landed(), []);
  for (const run of release) run();
  for (let i = 0; i < 80 && landed().length < ids.length; i++) await nextTurn();
  assert.deepEqual(landed(), ids);
  assert.deepEqual(loose(), []);
});

void test('disposing a live round cancels both queued banks without reviving loose effects', async (t) => {
  const { audio, start, play, release, cancelled, landed, loose } =
    holdImpacts(t);
  await start();
  play();
  assert.equal(release.length, 2);
  audio.dispose();
  for (const run of release) run();
  await nextTurn();
  assert.equal(cancelled.length, 2);
  assert.deepEqual(landed(), []);
  assert.deepEqual(loose(), []);
});
