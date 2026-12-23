import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS } from '../lib/game/content';
import { createGame, TRACK, STEP } from '../lib/game/game-state';
import { stepFlight } from '../lib/game/airborne';
import { RIVAL_SOUNDS } from '../lib/game/data/roadshow';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import type { AudioId } from '../lib/game/catalogue/audio-assets';
import { studio } from './support/studio';

void test('the first rebound plays once per venue on the same tick as the animation without affecting flight', () => {
  for (const { id } of WORLDS) {
    const x = TRACK.trampoline + 1140;
    const before = createGame();
    Object.assign(before, {
      phase: 'flight',
      phaseTime: 1,
      x: x - 9,
      y: -285,
      vx: 840,
      vy: -20,
      launched: true,
      world: id,
    });
    const after = structuredClone(before);
    before.contentVersion = 9;
    for (let i = 0; i < 28; i++) {
      stepFlight(before, STEP);
      stepFlight(after, STEP);
      assert.deepEqual(
        [after.x, after.y, after.distance, after.style],
        [before.x, before.y, before.distance, before.style],
      );
      if (i === 0) assert.ok(!after.events.length);
      if (i === 1) assert.equal(after.events.length, 1);
    }
    const beats = after.events.filter((e) => e.foley);
    assert.deepEqual(
      before.events.filter((e) => e.foley),
      [],
    );
    assert.equal(beats.length, 1);
    const hit = beats[0];
    if (!hit) assert.fail(id);
    assert.equal(hit.x, x);
    assert.deepEqual(eventAudio(hit), [RIVAL_SOUNDS[id]]);
    assert.deepEqual(eventAudio(hit, true), []);
  }
});

void test('the local recording stays off the loading bar, follows the mix and retires on the next booking', async (t) => {
  const { audio, tracks, context } = await studio();
  t.after(() => audio.dispose());
  const buffers = new Map<string, AudioBuffer>();
  Object.assign(audio, {
    buffers,
    load: async (id: AudioId) => {
      const cached = buffers.get(id);
      if (cached) return cached;
      tracks.push(id);
      const take = context.createBuffer(1, 40, 22050) as unknown as AudioBuffer;
      buffers.set(id, take);
      return take;
    },
  });
  await audio.prepareLevel('farm', false);
  assert.ok(!tracks.includes('bent-axle'));
  await audio.prepareComedy(10);
  assert.ok(buffers.has('bent-axle'));
  tracks.length = 0;
  await audio.prepareLevel('farm', false);
  await audio.prepareComedy(10);
  assert.equal(tracks.length, 0);
  await audio.prepareLevel('reef', false);
  assert.ok(!buffers.has('bent-axle'));
  audio.gentle = true;
  await audio.prepareComedy(10);
  assert.ok(!tracks.includes('royal-flush'));
  audio.gentle = false;
  await audio.prepareComedy(10);
  assert.ok(buffers.has('royal-flush'));
});
