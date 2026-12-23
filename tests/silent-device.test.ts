import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import * as preferences from '../lib/game/session/session-preferences';
import { GameRenderer } from '../lib/game/renderer';
import { readSave, STORAGE_KEY } from '../lib/game/storage';
import { menu } from './support/menu';
import { pair } from './support/save-tabs';
import { Stage, Output, plugIn } from './support/studio';

/** The browser lets the page play at once, like after an earlier visit. */
function stage(t: TestContext, sound = true) {
  const opened: Monitor[] = [];
  class Monitor extends Stage {
    destination = new Output();
    resumes = 0;
    suspends = 0;
    waiting?: Promise<void>;
    constructor() {
      super();
      opened.push(this);
    }
    async resume() {
      this.resumes++;
      if (this.waiting) await this.waiting;
      this.state = 'running';
    }
    async suspend() {
      this.suspends++;
      this.state = 'suspended';
    }
  }

  const release = plugIn(t, Monitor, opened);
  const data = new Map<string, string>();
  const writes: string[] = [];
  const tracks: string[] = [];
  const load = async (id: string) => {
    tracks.push(id);
    return { duration: 30 };
  };
  if (!sound) {
    const save = { ...readSave(), music: false, effects: false };
    data.set(STORAGE_KEY, JSON.stringify(save));
  }
  const { game, screens } = menu({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
      writes.push(value);
    },
  });
  Object.assign(game.audio, { load });
  release(game);
  async function start() {
    await game.audio.unlock();
    const device = opened[0];
    if (!device) assert.fail('Device did not open');
    return device;
  }
  return { game, screens, writes, opened, tracks, start };
}

void test('a page saved with the sound off opens no device until both buses return', async (t) => {
  const { game, screens, writes, opened, tracks } = stage(t, false);
  await game.audio.unlock();
  assert.equal(game.audio.context, null);
  assert.deepEqual([opened.length, tracks.length], [0, 0]);
  const initial = screens.length;
  preferences.toggleSound(game);
  await turn();
  assert.equal(opened.length, 1);
  assert.equal(writes.length, 1);
  assert.equal(screens.length, initial + 2);
  assert.deepEqual([game.save.music, game.save.effects], [true, true]);
  assert.deepEqual(tracks, ['main']);
  assert.equal(opened[0]?.starts.filter((s) => s.loop).length, 1);
});

void test('the title music starts with the page and one press on Mute saves both buses once', async (t) => {
  const { game, writes, opened, tracks } = stage(t);
  await turn();
  const [device] = opened;
  if (!device) assert.fail('The page did not open a device');
  assert.deepEqual(tracks, ['main']);
  assert.equal(device.live().filter((s) => s.loop).length, 1);
  preferences.toggleSound(game);
  device.advance(0.03);
  await turn();
  assert.equal(writes.length, 1);
  assert.deepEqual([game.save.music, game.save.effects], [false, false]);
  assert.equal(device.state, 'suspended');
  assert.deepEqual(device.live(), []);
  assert.equal(opened.length, 1);
});

void test('a mixed global Mute keeps both edits after a denied write and a newer tab save', (t) => {
  const { first, tab, store, reload } = pair(t);
  const other = tab().game;
  first.setPreference('effects', false);
  store.readable = false;
  preferences.toggleSound(first);
  assert.deepEqual([first.save.music, first.save.effects], [false, false]);
  store.readable = true;
  other.setPreference('effects', true);
  other.setPreference('gentle', true);
  first.setPreference('reduced', true);
  const saved = reload();
  assert.deepEqual(
    [saved.music, saved.effects, saved.gentle, saved.reduced],
    [false, false, true, true],
  );
});

void test('a late title recording cannot start after Mute closes the output', async (t) => {
  const { game, opened } = stage(t);
  const response = Promise.withResolvers<{ duration: number }>();
  Object.assign(game.audio, { load: () => response.promise });
  await turn();
  const [device] = opened;
  if (!device) assert.fail('The page did not open a device');
  preferences.toggleSound(game);
  response.resolve({ duration: 30 });
  await turn();
  device.advance(0.03);
  await turn();
  assert.equal(device.state, 'suspended');
  assert.deepEqual(device.live(), []);
});

void test('only the last muted bus sleeps the device after the song and thunder release', async (t) => {
  const { game, start } = stage(t);
  const device = await start();
  game.publish();
  await turn();
  game.audio.event({ kind: 'weather', sound: 'foley-thunder', x: 0, y: 0 });
  device.advance(0.04);
  assert.equal(device.live().length, 2);
  game.setPreference('music', false);
  assert.equal(device.markers.length, 0);
  assert.equal(device.resumes, 0);
  game.setPreference('effects', false);
  const [marker] = device.markers;
  if (!marker) assert.fail('No audio-thread drain');
  for (const voice of device.starts) {
    assert.equal(voice.output?.gain.ramps.at(-1)?.value, 0);
    assert.ok(
      voice.stopAt > device.currentTime && voice.stopAt <= marker.stopAt,
    );
  }
  device.advance(0.004);
  await turn();
  assert.equal(device.state, 'running');
  device.advance(0.02);
  await turn();
  assert.equal(device.state, 'suspended');
  assert.equal(device.suspends, 1);
  assert.deepEqual(device.live(), []);
});

void test('silent Resume and Run keep audio frozen while recording the new press', async (t) => {
  const { game, start } = stage(t);
  const device = await start();
  game.graphics = new GameRenderer(game.canvas, 1);
  game.graphics.ready = true;
  t.mock.method(game.graphics, 'event', () => {});
  game.screen = 'game';
  game.state.phase = 'runup';
  game.pause(true);
  device.advance(0.03);
  await turn();
  game.setPreference('music', false);
  game.setPreference('effects', false);
  game.pause(false);
  game.action('primary', false, 'touch');
  assert.equal(game.state.paused, false);
  assert.equal(game.recordedEvents.at(-1)?.kind, 'tap');
  assert.equal(device.resumes, 0);
  assert.equal(device.state, 'suspended');
  game.setPreference('effects', true);
  await turn();
  assert.equal(device.state, 'running');
  assert.equal(device.resumes, 1);
  const heard = device.starts.length;
  game.audio.event({ kind: 'weather', sound: 'foley-thunder', x: 0, y: 0 });
  assert.equal(device.starts.length, heard + 1);
  assert.equal(device.starts.at(-1)?.loop, false);
});

void test('unmuting before the drain ends cancels suspension without reviving the old song', async (t) => {
  const { game, start } = stage(t);
  const device = await start();
  game.publish();
  await turn();
  device.advance(0.05);
  game.setPreference('music', false);
  game.setPreference('effects', false);
  assert.equal(device.markers.length, 1);
  device.advance(0.002);
  game.setPreference('music', true);
  await turn();
  device.advance(0.08);
  await turn();
  assert.equal(device.suspends, 0);
  assert.equal(device.state, 'running');
  assert.equal(device.starts.length, 2);
  assert.deepEqual(device.live(), [device.starts[1]]);
});

void test('changing settings in a paused menu defers the only wake until Resume', async (t) => {
  const { game, start } = stage(t);
  const device = await start();
  game.screen = 'game';
  game.state.phase = 'flight';
  game.pause(true);
  device.advance(0.03);
  await turn();
  game.setPreference('music', false);
  game.setPreference('effects', false);
  game.setPreference('music', true);
  await turn();
  assert.equal(device.resumes, 0);
  game.pause(false);
  await turn();
  assert.equal(device.resumes, 1);
  assert.equal(device.state, 'running');
});

for (const hold of ['hidden', 'exporting', 'graphicsLost'] as const) {
  void test(`an enable setting cannot wake the sleeping title while ${hold}`, async (t) => {
    const { game, start } = stage(t);
    const device = await start();
    game.audio.pause();
    device.advance(0.03);
    await turn();
    const heard = device.starts.length;
    if (hold === 'hidden') Object.assign(document, { hidden: true });
    else game[hold] = true;
    game.setPreference('music', false);
    game.setPreference('music', true);
    await turn();
    assert.equal(device.resumes, 0);
    assert.equal(device.state, 'suspended');
    assert.equal(device.starts.length, heard);
  });
}

void test('a late native resume cannot strand an already muted device awake', async (t) => {
  const { game, start } = stage(t);
  const device = await start();
  game.audio.pause();
  device.advance(0.03);
  await turn();
  game.setPreference('music', false);
  game.setPreference('effects', false);
  const late = Promise.withResolvers<void>();
  device.waiting = late.promise;
  game.setPreference('music', true);
  game.setPreference('music', false);
  await turn();
  late.resolve();
  await turn();
  device.advance(0.03);
  await turn();
  assert.equal(device.state, 'suspended');
  assert.deepEqual(device.live(), []);
});

for (const action of ['pause', 'return', 'deny'] as const) {
  void test(`pending audio handles blur followed by ${action} without overlapping device commands`, async (t) => {
    const { game, start } = stage(t);
    const device = await start();
    game.audio.pause();
    device.advance(0.04);
    await turn();
    assert.equal(device.state, 'suspended');
    const heard = device.starts.length;
    const late = Promise.withResolvers<void>();
    device.waiting = late.promise;
    const first = game.audio.unlock();
    game.audio.pause();
    await turn();
    assert.equal(
      device.suspends,
      1,
      'no overlapping suspend on an unopened clock',
    );
    const next = action === 'return' ? game.audio.unlock() : undefined;
    if (action === 'deny') late.reject(new Error('not allowed'));
    else late.resolve();
    await Promise.all([first, next]);
    await turn();
    assert.equal(device.suspends, action === 'pause' ? 2 : 1);
    assert.equal(device.state, action === 'return' ? 'running' : 'suspended');
    device.waiting = undefined;
    await game.audio.unlock();
    assert.equal(device.state, 'running');
    assert.equal(device.starts.length, heard);
  });
}
