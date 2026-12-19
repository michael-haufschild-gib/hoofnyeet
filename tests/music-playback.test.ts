import test from 'node:test';
import assert from 'node:assert/strict';
import { studio, type Output } from './support/studio';
import { createGame } from '../lib/game/game-state';
import { GATE, boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { RHYTHM } from '../lib/game/catalogue/crash-show';

void test('a cut starts three native loops together and does no synthesis while playing or seeking', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  s.contentVersion = 7;
  s.phase = 'flight';
  s.phaseTime = GATE.first + 2 * GATE.gap;
  context.state = 'suspended';
  await audio.prepare([], s);
  await audio.prepare([], s);
  audio.tick(s);
  assert.equal(context.starts.length, 0);
  assert.equal(context.frames.length, 4);
  context.state = 'running';
  audio.tick(s);
  assert.equal(context.live().length, 3);
  for (const source of context.live()) {
    assert.equal(source.loop, true);
    assert.equal(source.at, 1 + 256 / context.sampleRate);
    assert.ok(Math.abs(source.offset - 2 * GATE.gap) < 1e-7);
    assert.equal(source.playbackRate.value, 1);
  }
  const crowd = context.starts[2]?.output?.gain;
  assert.equal(crowd?.value, 0);
  s.crew = passGate(boardingOrder(s.world, s.seed), GATE.first, true, 0.5);
  for (let i = 0; i < 120; i++) {
    s.phaseTime += 1 / 60;
    context.currentTime += 1 / 60;
    audio.tick(s);
  }
  assert.equal(context.starts.length, 3);
  assert.equal(crowd?.targets.length, 1);
  assert.ok((crowd?.value ?? 0) > 0);
  for (let i = 0; i < 20; i++) {
    audio.seekMusic(0.7);
    s.phaseTime = 0.25 * i;
    audio.tick(s);
    assert.ok(context.live().length <= 6);
    assert.equal(context.starts.at(-1)?.playbackRate.value, 0.7);
  }
  assert.equal(context.frames.length, 4);
  audio.reset();
  context.advance(0.015);
  assert.equal(context.live().length, 0);
  s.phase = 'landing';
  s.phaseTime = RHYTHM.first;
  audio.tick(s);
  assert.equal(context.live().length, 3);
  for (const { playbackRate, offset } of context.live()) {
    assert.ok(Math.abs(playbackRate.value * RHYTHM.gap - GATE.gap) < 1e-7);
    assert.ok(Math.abs(offset - GATE.gap) < 1e-7);
  }
  audio.dispose();
  assert.equal(context.live().length, 0);
});

void test('failed launches play one sliding ending once and never restart at the end of a cut', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  s.phase = 'landing';
  s.failed = true;
  s.phaseTime = 0.33;
  await audio.prepare([], s);
  audio.tick(s);
  assert.equal(context.starts.length, 1);
  const source = context.starts[0];
  assert.equal(source?.loop, false);
  assert.equal(source?.offset, 0.33);
  for (let i = 0; i < 120; i++) {
    context.currentTime += 1 / 60;
    s.phaseTime += 1 / 60;
    audio.tick(s);
  }
  audio.seekMusic();
  audio.tick(s);
  assert.equal(context.starts.length, 1);
  audio.dispose();
});

void test('menu input starts the main loop without frames, follows a pentatonic hook and limits overlapping notes', async () => {
  const { audio, context, tracks } = await studio();
  audio.effects = false;
  for (let i = 0; i < 12; i++) audio.titleBoop('honcho');
  await Promise.resolve();
  assert.deepEqual(tracks, ['main']);
  assert.equal(context.live().filter((source) => source.loop).length, 1);
  assert.ok(context.live().length <= 3);
  const keys = context.starts.filter((source) => !source.loop);
  assert.equal(new Set(keys.map((source) => source.buffer)).size, 1);
  const melody = keys.map((source) =>
    Math.round(Math.log2(source.playbackRate.value) * 12),
  );
  assert.deepEqual(melody.slice(0, 8), [0, 4, 7, 9, 7, 4, 2, 0]);
  context.currentTime += 1;
  audio.titleBoop();
  assert.equal(context.starts.at(-1)?.playbackRate.value, 1);
  audio.music = false;
  const before = context.starts.length;
  audio.titleBoop('flaps');
  assert.equal(context.starts.length, before);
  audio.effects = true;
  audio.titleBoop('flaps');
  assert.equal(context.starts.length, before + 1);
  assert.equal(context.starts[before]?.buffer?.sampleRate, 22050);
  audio.dispose();
  context.advance(0.015);
  assert.equal(context.live().length, 0);
});

void test('a dropped theme retries on the next menu gesture, without polling on every tick', async () => {
  const { audio, context } = await studio();
  let calls = 0;
  Object.assign(audio, {
    load: async () => (++calls === 1 ? null : { duration: 30 }),
  });
  audio.effects = false;
  audio.titleBoop();
  await Promise.resolve();
  for (let i = 0; i < 6; i++) audio.tick(createGame());
  assert.equal(calls, 1);
  audio.titleBoop();
  await Promise.resolve();
  assert.equal(calls, 2);
  assert.equal(context.live().filter((source) => source.loop).length, 1);
  audio.dispose();
});

void test('late menu decodes, suspended frames and disposed scores cannot interrupt the current section', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  await audio.prepare([], s);
  let finish = () => {};
  Object.assign(audio, {
    load: () =>
      new Promise((resolve) => {
        finish = () => resolve({ duration: 30 });
      }),
  });
  audio.titleBoop();
  s.phase = 'flight';
  audio.tick(s);
  finish();
  await Promise.resolve();
  assert.equal(context.live().filter((source) => source.loop).length, 3);
  const count = context.starts.length;
  s.paused = true;
  s.phase = 'landing';
  audio.tick(s);
  assert.equal(context.starts.length, count);
  audio.reset();
  audio.titleBoop();
  const pending = context.starts.length;
  audio.dispose();
  finish();
  await Promise.resolve();
  assert.equal(context.starts.length, pending);
  assert.equal(context.live().length, 0);
});

void test('a rejected score allocation keeps the bundled boss arrangement playable on low memory devices', async () => {
  const { audio, context, tracks } = await studio();
  const s = createGame();
  s.boss = true;
  s.phase = 'flight';
  context.declined = true;
  await audio.prepare([], s);
  tracks.length = 0;
  audio.tick(s);
  await Promise.resolve();
  assert.deepEqual(tracks, ['boss-act1']);
  assert.equal(context.live().length, 1);
  assert.equal(context.live()[0]?.loop, true);
  audio.dispose();
});

void test('muted effects and ordinary debris never bury the rhythm while a major impact ducks it briefly', async () => {
  const { audio, context } = await studio();
  const mix = audio as unknown as {
    duckGain: Output;
    buffers: Map<string, unknown>;
  };
  for (const key of ['nuclear', 'blood-bag'])
    mix.buffers.set(key, { duration: 1 });
  const play = (sound: string) =>
    audio.event({ kind: 'crunch', sound, x: 0, y: 0 });
  audio.effects = false;
  play('nuclear');
  audio.effects = true;
  play('blood-bag');
  play('go-quack');
  play('bounce');
  const targets = mix.duckGain.gain.targets;
  assert.ok(
    targets.every((level) => level === 1),
    'no duck during mute or debris',
  );
  const before = targets.length;
  play('nuclear');
  const [dip, recovered] = targets.slice(before);
  assert.ok((dip ?? 1) < 0.7);
  assert.equal(recovered, 1);
  audio.dispose();
  assert.equal(context.live().length, 0);
});

void test('a rejected native pause still silences the mix until another gesture resumes play', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  audio.tick(s);
  Object.assign(context, {
    suspend: () => Promise.reject(new Error('Cannot suspend')),
    resume: () => Promise.resolve(),
  });
  const mix = audio as unknown as { output: Output };
  audio.pause();
  await Promise.resolve();
  context.advance(0.02);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(mix.output.gain.value, 0);
  const before = context.starts.length;
  s.phase = 'landing';
  audio.tick(s);
  audio.titleBoop('eggatha');
  assert.equal(context.starts.length, before);
  await audio.unlock();
  audio.tick(s);
  context.advance(0.015);
  assert.equal(mix.output.gain.value, 1);
  assert.equal(context.live().length, 3);
  audio.dispose();
});

void test('muting and restoring a slow replay keeps its tempo and stays at the current gate', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  audio.seekMusic(0.7);
  audio.tick(s);
  assert.equal(context.live().length, 3);
  audio.music = false;
  s.phaseTime = GATE.first + 3 * GATE.gap;
  audio.tick(s);
  assert.equal(context.live().length, 0);
  audio.music = true;
  audio.tick(s);
  assert.equal(context.live().length, 3);
  for (const source of context.live()) {
    assert.equal(source.playbackRate.value, 0.7 * 0.94);
    assert.ok(Math.abs(source.offset - 3 * GATE.gap) < 1e-7);
  }
  audio.dispose();
});

void test('a superseded course and disposal cancel pending native score allocations before they paint', async () => {
  const { audio, context } = await studio();
  const s = createGame();
  const first = audio.prepare([], s);
  s.world = 'afterlife';
  s.phase = 'landing';
  await Promise.all([first, audio.prepare([], s)]);
  audio.tick(s);
  assert.equal(context.frames.length, 4);
  assert.equal(context.live().length, 3);
  s.world = 'moon';
  const second = audio.prepare([], s);
  audio.dispose();
  await second;
  assert.equal(context.live().length, 0);
  assert.equal(context.frames.length, 4);
});

void test('Back during a pending menu decode starts a new loop and ignores the superseded one', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const late = Promise.withResolvers<{ duration: number }>();
  let menus = 0;
  Object.assign(audio, {
    load: (key: string) =>
      key === 'main' && ++menus === 1
        ? late.promise
        : Promise.resolve({ duration: 30 }),
  });
  audio.effects = false;
  audio.titleBoop();
  const back = new AbortController();
  const loading = audio.prepareLevel('farm', false, undefined, back.signal);
  back.abort();
  audio.titleBoop();
  await Promise.resolve();
  assert.equal(menus, 2);
  const [theme] = context.live().filter((part) => part.loop);
  assert.ok(theme?.buffer?.duration === 30);
  late.resolve({ duration: 12 });
  await loading;
  assert.deepEqual(
    context.live().filter((part) => part.loop),
    [theme],
  );
  await audio.prepareLevel('farm', false);
  assert.equal(context.live().includes(theme), true);
});
