import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { menu } from './support/menu';
import { Output, Stage, plugIn } from './support/studio';

/** A page in a browser that wants to see a gesture before it makes a sound. */
function blockedPage(t: TestContext) {
  const permission = { granted: false };
  const opened: Device[] = [];
  class Device extends Stage {
    destination = new Output();
    override state = 'suspended';
    constructor() {
      super();
      opened.push(this);
    }
    async resume() {
      // A real browser leaves this promise open until it is allowed.
      if (!permission.granted) return new Promise<void>(() => {});
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
  }
  const release = plugIn(t, Device, opened);
  const { game, win } = menu();
  Object.assign(game.audio, { load: async () => ({ duration: 30 }) });
  release(game);
  const press = async (type: string) => {
    permission.granted = true;
    win.dispatchEvent(new Event(type));
    await pause(5);
  };
  const songs = () =>
    opened.flatMap((device) => device.live()).filter((source) => source.loop);
  return { game, opened, press, songs };
}

void test('a blocked page stays silent and plays its song once after the first click anywhere', async (t) => {
  const { opened, press, songs } = blockedPage(t);
  await pause(5);
  assert.equal(opened[0]?.state, 'suspended');
  assert.deepEqual(songs(), []);
  await press('pointerdown');
  assert.equal(opened[0]?.state, 'running');
  await press('pointerup');
  await press('click');
  assert.equal(songs().length, 1);
  await press('click');
  assert.equal(songs().length, 1);
  assert.equal(opened.length, 1);
});

void test('a first press that leaves the title opens the device without starting its song', async (t) => {
  const { game, opened, press, songs } = blockedPage(t);
  await press('pointerdown');
  game.screen = 'game';
  await press('click');
  assert.equal(opened[0]?.state, 'running');
  assert.deepEqual(songs(), []);
});

void test('a disposed page ignores later gestures and never opens a second device', async (t) => {
  const { game, opened, press } = blockedPage(t);
  game.dispose();
  await press('pointerdown');
  await press('click');
  assert.equal(opened.length, 1);
  assert.notEqual(opened[0]?.state, 'running');
});
