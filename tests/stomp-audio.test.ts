import assert from 'node:assert/strict';
import test from 'node:test';
import { eventCast } from '../lib/game/acts/casting';
import { recordedSet } from '../lib/game/audio/live-mix';
import { soundPriority } from '../lib/game/catalogue/audio-assets';
import type { WorldId } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { newRun } from '../lib/game/run';
import { STEP, type GameEvent, type GameState } from '../lib/game/simulation';
import { drop } from './support/landing';
import { studio } from './support/studio';

function clearBoss(state: GameState) {
  const run = newRun('tour', 71, false, undefined, 'standard', 'classic', 10);
  run.stage = 2;
  state.bill = eventCast(run);
  state.bossHits = 2;
  state.havoc = 600;
  const show = state.wreck?.show ?? assert.fail('No show for the boss');
  show.bounces = 1;
  show.calls = 1;
}

function boot(world: WorldId, version = 10, boss = false) {
  const { state, wreck } = drop({ world, version, boss, seed: 74, catches: 0 });
  try {
    const events: GameEvent[] = [];
    for (let i = 0; i < 3200; i++) {
      wreck.step(STEP);
      const hits = wreck.drain();
      events.push(...hits);
      if (!hits.some((e) => e.sound === 'wallop')) continue;
      state.wreck = wreck.snapshot();
      const sole = state.wreck.show?.stomp?.strike;
      if (!sole) continue;
      if (boss) clearBoss(state);
      for (let n = 0; n * STEP < 0.6; n++) {
        wreck.step(STEP);
        events.push(...wreck.drain());
      }
      const sounds = events.filter((e) => e.sound?.startsWith('giblet-'));
      return { sole, sounds, state };
    }
    assert.fail('No supported boot in ' + world);
  } finally {
    wreck.dispose();
  }
}

void test('each supported boot gives the local prop one delayed accent on the replay clock', async () => {
  await initPhysics();
  const groups = [
    ['giblet-pop', ['candy', 'feast', 'gut', 'glue', 'vault', 'uranus']],
    ['giblet-burp', ['office', 'moon', 'reef', 'jurassic', 'clock', 'radio']],
    [
      'giblet-squeak',
      ['farm', 'carnival', 'afterlife', 'opera', 'chapel', 'hatchery'],
    ],
  ] as const;
  for (const [sound, venues] of groups) {
    assert.equal(soundPriority(sound), soundPriority('wallop'));
    for (const world of venues) {
      const { sole, sounds, state } = boot(world);
      assert.equal(sounds.length, 1, world);
      const e = sounds[0] ?? assert.fail('No payoff for ' + world);
      assert.equal(e.sound, sound, world);
      assert.equal(e.foley, true);
      assert.equal(e.x, sole.x);
      assert.equal(e.y, sole.y);
      const lag = (e.time ?? 0) - sole.at;
      assert.ok(lag >= 0.17 && lag < 0.17 + STEP, world);
      assert.ok(recordedSet(sounds, state).files.includes(sound));
      assert.ok(!recordedSet(sounds, state, true).files.includes(sound));
    }
  }
});

void test('archived boots and a solved boss clue keep their original sound', async () => {
  await initPhysics();
  assert.deepEqual(boot('farm', 9).sounds, []);
  assert.deepEqual(boot('farm', 10, true).sounds, []);
});

void test('the recoil cannot play twice, through a mute, or in gentle mode', async (t) => {
  await initPhysics();
  const e = boot('farm').sounds[0] ?? assert.fail('Missing first recoil');
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const voice = context.createBuffer(1, 5500, 22050);
  Object.assign(audio, { buffers: new Map([[e.sound, voice]]) });
  audio.gentle = true;
  audio.event(e);
  audio.reset();
  audio.gentle = false;
  audio.effects = false;
  audio.event(e);
  assert.equal(context.starts.length, 0);
  audio.reset();
  audio.effects = true;
  audio.event(e);
  audio.event(e);
  assert.equal(context.starts.length, 1);
  assert.equal(context.starts[0]?.buffer, voice);
  audio.reset();
  audio.event(e);
  assert.equal(context.starts.length, 2);
});
