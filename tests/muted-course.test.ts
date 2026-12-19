import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as later } from 'node:timers/promises';
import { HorseAudio } from '../lib/game/audio';
import { createGame } from '../lib/game/game-state';
import { LiveMix } from '../lib/game/audio/live-mix';
import { studioMenu } from './support/menu';
import { studio } from './support/studio';

void test('a silent game requests no device, music, effects or generated buffers', async (t) => {
  const unopened = new HorseAudio();
  t.after(() => unopened.dispose());
  unopened.music = false;
  unopened.effects = false;
  const probe = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 404 }),
  );
  await unopened.unlock();
  await unopened.prepareLevel('farm', false);
  assert.equal(unopened.context, null);
  assert.equal(probe.mock.callCount(), 0);

  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  audio.effects = false;
  const progress: number[] = [];
  await audio.prepareLevel('farm', false, (v) => progress.push(v));
  await audio.prepareComedy(9);
  assert.deepEqual(progress, [1]);
  assert.equal(tracks.length, 0);
  assert.deepEqual(context.frames, []);
  assert.deepEqual(context.starts, []);
});

void test('music only and effects only do not prepare the muted bus', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.effects = false;
  await audio.prepareLevel('farm', false);
  await audio.prepareComedy(9);
  assert.deepEqual(tracks, ['farm']);
  assert.equal(context.frames.length, 5); // launch pluck and four score buffers
  const other = await studio();
  t.after(() => other.audio.dispose());
  other.audio.music = false;
  await other.audio.prepareLevel('moon', false);
  assert.ok(other.tracks.includes('splat'));
  assert.ok(!other.tracks.includes('moon'));
  assert.equal(other.context.starts.length, 0);
  other.audio.music = true;
  const s = createGame();
  s.world = 'moon';
  s.phase = 'flight';
  other.audio.tick(s);
  for (let i = 0; i < 120 && other.context.starts.length < 3; i++) {
    await later(5);
    other.audio.tick(s);
  }
  assert.equal(other.context.starts.filter((source) => source.loop).length, 3);
  assert.ok(other.tracks.includes('moon'));
});

void test('turning one bus off while waking the other retains the recorded song, local hit and cast', () => {
  const mute = { music: false, effects: false };
  const both = { music: true, effects: true };
  for (const world of ['farm', 'glue'] as const) {
    const all = new LiveMix(world, false).select(both);
    for (const first of ['effects', 'music'] as const) {
      const live = new LiveMix(world, false);
      live.select({ ...mute, [first]: true });
      const switched = live.select({ ...both, [first]: false });
      assert.deepEqual(switched, all, world + ' first prepared ' + first);
      assert.equal(live.missing(both), false);
    }
  }
});

for (const delayed of [false, true]) {
  void test(`unmuting music on idle results starts the local band after ${delayed ? 'resume' : 'synthesis'} without another frame`, async (t) => {
    const { game, audio, context, tracks } = await studioMenu(t);
    game.save.music = false;
    game.save.effects = !delayed;
    game.syncPreferences();
    await audio.prepareLevel('reef', false);
    game.screen = 'results';
    game.state.phase = 'results';
    game.state.world = 'reef';
    if (delayed) {
      context.state = 'suspended';
      Object.assign(context, {
        resume: async () => {
          await later(0);
          context.state = 'running';
        },
      });
    }
    game.setPreference('music', true);
    for (let i = 0; i < 120 && context.starts.length < 3; i++) await later(5);
    assert.equal(context.starts.filter((source) => source.loop).length, 3);
    assert.ok(!tracks.includes('main'));
  });
}

void test('turning sound back on catches up on the current cast once and leaves clips independent', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  audio.effects = false;
  await audio.prepareLevel('farm', false);
  await audio.prepareLevel('reef', false);
  assert.equal(tracks.length, 0);
  const s = createGame();
  s.world = 'reef';
  s.phase = 'flight';
  audio.music = true;
  for (let i = 0; i < 120 && context.starts.length < 3; i++) {
    audio.tick(s);
    await later(5);
  }
  assert.equal(context.starts.filter((source) => source.loop).length, 3);
  assert.equal(tracks.length, 0);
  audio.effects = true;
  audio.tick(s);
  for (let i = 0; i < 120 && !tracks.includes('tissue-stretch'); i++) {
    await later(5);
    audio.tick(s);
  }
  assert.equal(tracks.filter((id) => id === 'tissue-stretch').length, 1);
  assert.ok(!tracks.includes('farm'));
  audio.effects = false;
  audio.music = false;
  tracks.length = 0;
  await audio.prepare(
    [{ kind: 'crunch', sound: 'splat', x: 0, y: 0 }],
    createGame(),
  );
  assert.ok(tracks.includes('farm') && tracks.includes('splat'));
});

void test('replay during the results unmute waits for local stems without a fallback or a late curtain', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = audio.effects = false;
  await audio.prepareLevel('reef', false);
  const s = createGame();
  s.world = 'reef';
  s.phase = 'results';
  audio.music = true;
  audio.tick(s);
  audio.reset();
  const frame = { ...s, phase: 'flight' as const, sceneTime: 3, phaseTime: 1 };
  audio.tick(frame);
  assert.deepEqual(tracks, []);
  for (let i = 0; i < 120 && !context.starts.length; i++) {
    await later(5);
    audio.tick(frame);
  }
  assert.equal(context.starts.length, 3);
  assert.equal(context.starts[0]?.playbackRate.value, 0.94);
  assert.deepEqual(tracks, []);
});
