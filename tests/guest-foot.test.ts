import assert from 'node:assert/strict';
import test from 'node:test';
import { WILD_FEET, type WildFoot } from '../lib/game/catalogue/shoes/footwear';
import {
  drawShoe,
  markShoe,
  readShoes,
} from '../lib/game/catalogue/shoes/draw';
import { WORLDS } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { replayFrame } from '../lib/game/replay';
import { buildRecording, recordPose } from '../lib/game/session/capture';
import { captureMotion, restoreMotion } from '../lib/game/sharing/body-motion';
import { createGame, startGame, type GameState } from '../lib/game/simulation';
import { defaultSave, finishRound, readSave } from '../lib/game/storage';
import { supportedLanding } from './support/landing';
import { theatre } from './renderer-theatre';

void test('every course gives one seeded ticket in eight a cameo only after a home premiere', () => {
  const state = createGame();
  state.contentVersion = 11;
  state.boss = false;
  const history = { home: WORLDS.map(({ id }) => id) };
  for (const { id } of WORLDS) {
    state.world = id;
    state.seed = 7427;
    const counts = new Map<WildFoot, number>();
    for (let i = 1; i <= 4096; i++) {
      const guest = drawShoe(history, state, i);
      if (!guest) continue;
      assert.equal(drawShoe({ home: [] }, state, i), undefined, id);
      assert.equal(
        drawShoe({ ...history, last: guest }, state, i),
        undefined,
        id,
      );
      assert.equal(
        drawShoe(history, { ...state, boss: true }, i),
        undefined,
        id,
      );
      assert.equal(
        drawShoe(history, { ...state, contentVersion: 10 }, i),
        undefined,
        id,
      );
      assert.equal(drawShoe(history, state, i), guest, id);
      counts.set(guest, (counts.get(guest) ?? 0) + 1);
    }
    const n = [...counts.values()].reduce((a, b) => a + b, 0);
    assert.ok(n > 405 && n < 623, id + ' drew ' + n);
    for (const guest of WILD_FEET)
      assert.ok((counts.get(guest) ?? 0) > 47, id + ' ' + guest);
  }
});

void test('saves remember real landings and enforce the rest turn across reloads and misses', async () => {
  await initPhysics();
  const state = supportedLanding(11).state;
  const initial = defaultSave();
  const home = finishRound(initial, state);
  assert.deepEqual(initial.soles, { home: [] });
  assert.deepEqual(home.soles, { home: ['farm'] });
  state.wildFoot = 'director';
  const surprise = finishRound(home, state);
  const restored = readSave({ getItem: () => JSON.stringify(surprise) });
  assert.deepEqual(restored.soles, { home: ['farm'], last: 'director' });
  assert.equal(
    markShoe(restored.soles, { ...state, failed: true }),
    restored.soles,
  );
  assert.equal(
    markShoe(restored.soles, { ...state, wreck: null }),
    restored.soles,
  );
  delete state.wildFoot;
  const next = finishRound(restored, state);
  assert.deepEqual(next.soles, home.soles);
  assert.deepEqual(
    readShoes({ home: ['farm', 'farm', 'missing'], last: '../other' }),
    home.soles,
  );
  assert.deepEqual(readShoes(null), { home: [] });
});

void test('a recorded guest survives a clean state reset, archive packing and arbitrary scrubs', async () => {
  await initPhysics();
  const { state, frame } = supportedLanding(11);
  const frames: GameState[] = [];
  const source = {
    frames,
    recordTime: 0,
    state,
    renderer: {
      hat: 'helmet',
      ponyId: 'buttercup',
      gentle: false,
      reduced: false,
    } as const,
    recordedEvents: [],
  };
  state.wildFoot = 'pigeon';
  for (let i = 0; i < 4; i++) {
    state.time = source.recordTime = i / 10;
    state.phase = i ? 'landing' : 'flight';
    state.wreck = i ? { ...frame, time: frame.time + state.time } : null;
    recordPose(source);
  }
  const { recording, motion } = structuredClone(
    captureMotion(buildRecording(source)),
  );
  assert.ok((motion?.stream.length ?? 0) > 0);
  startGame(state);
  assert.equal(state.wildFoot, undefined);
  const tape = restoreMotion(recording, motion);
  assert.deepEqual(tape.frames.at(-1)?.wreck?.bodies, frame.bodies);
  for (const at of [0.3, 0.1, 0.29, 0, 0.173])
    assert.equal(replayFrame(tape.frames, at).wildFoot, 'pigeon');
});

void test('a guest sheet streams once outside base load and retires its decoded pixels for the next guest', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  for (const id of WILD_FEET)
    assert.equal(r.textures['stomp-' + id], undefined);
  const first = r.prepareFoot('pigeon');
  assert.equal(first, r.prepareFoot('pigeon'));
  assert.deepEqual(await first, { status: 'ready', id: 'pigeon' });
  const picture = r.textures['stomp-pigeon'] ?? assert.fail('Missing pigeon');
  assert.equal(picture.source, r.textures['sole-pigeon-spat']?.source);
  assert.equal(picture.source.resource?.width, 2048);
  await r.prepareFoot('director');
  assert.ok(!picture.source.resource);
  assert.equal(r.textures['stomp-zombie'], undefined);
  const pose = createGame();
  pose.wildFoot = 'pigeon';
  await r.prepareOutfits([createGame(), pose]);
  assert.equal(r.textures['stomp-pigeon'], picture);
  assert.equal(picture.source.resource?.width, 2048);
  assert.deepEqual(await r.prepareFoot(), { status: 'local' });
  assert.ok(!picture.source.resource);
});

void test('a retired request, dead context or missing picture chooses the resident shoe without poisoning retry', async (t) => {
  const { r, restore } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const retired = r.prepareFoot('pigeon');
  await r.prepareFoot();
  assert.equal((await retired).status, 'retired');
  assert.equal(r.textures['stomp-pigeon'], undefined);
  const lost = r.prepareFoot('zombie');
  restore();
  assert.equal((await lost).status, 'lost');
  const message = new Error('offline');
  const load = t.mock.method(r.artwork, 'load', async () => {
    throw message;
  });
  const failure = await r.prepareFoot('director');
  assert.deepEqual(failure, {
    status: 'failed',
    id: 'director',
    error: message,
  });
  assert.equal(r.textures['stomp-director'], undefined);
  load.mock.restore();
  assert.deepEqual(await r.prepareFoot('director'), {
    status: 'ready',
    id: 'director',
  });
});
