import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { recordedSet } from '../lib/game/audio/live-mix';
import { groundTake } from '../lib/game/audio/mix/ground';
import {
  isSkipSound,
  SKIP_TAKE,
  skipSound,
} from '../lib/game/audio/mix/skip-sound';
import { levelAudio } from '../lib/game/catalogue/audio-assets';
import { initPhysics } from '../lib/game/crash';
import {
  applyCrashFrame,
  createGame,
  STEP,
  stepGame,
  type GameEvent,
} from '../lib/game/simulation';
import { drop } from './support/landing';
import { studio } from './support/studio';

function play(version: number, active: boolean) {
  const { state, wreck } = drop({
    version,
    seed: 82,
    quality: 0.97,
    speed: 300,
    impact: { vx: 1250, vy: 278, disaster: 3 },
  });
  const skips: GameEvent[] = [];
  try {
    for (let i = 0; i < 2500; i++) {
      if (active && i % 38 === 4)
        wreck.action(i % 76 === 4 ? 'primary' : 'secondary');
      stepGame(state);
      wreck.step(STEP);
      applyCrashFrame(state, wreck.snapshot());
      skips.push(...wreck.drain().filter(isSkipSound));
      if (state.wreck?.show?.stomp?.strike) break;
    }
    return skips;
  } finally {
    wreck.dispose();
  }
}

void test('real skips speak once per compression, with or without taps, leaving the landing and legacy mix intact', async () => {
  await initPhysics();
  for (const active of [false, true]) {
    const beats = play(11, active);
    assert.ok(beats.length >= 2);
    assert.equal(new Set(beats.map((e) => e.id)).size, beats.length);
    assert.ok(beats.every((e) => !e.move && !e.carnage && !e.freeze));
    let prior = 0;
    for (const e of beats) {
      const now = e.time ?? assert.fail('No rebound clock');
      assert.ok(now - prior > 0.23);
      prior = now;
    }
    assert.deepEqual(play(11, active), beats);
    assert.deepEqual(play(10, active), []);
  }
});

void test('descent and release shape one short take already on board, with no skid loop or button cue', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 11 });
  t.after(() => wreck.dispose());
  const driver =
    wreck.pieces.get(wreck.focus.handle) ?? assert.fail('No driver');
  const log = { events: [] as GameEvent[] };
  const fire = (time: number, down: number, lift: number) => {
    wreck.elapsed = time;
    driver.arrival = { x: 29, y: down };
    skipSound(state, wreck, log, 16, lift);
  };
  fire(0.025, 18, 13);
  fire(1, 12, 2);
  assert.equal(log.events.length, 0);
  fire(1.5, 6, 6);
  fire(2, 15, 13);
  const [light, heavy] = log.events;
  if (!light || !heavy) assert.fail('Missing skip');
  assert.ok((light.value ?? 1) < (heavy.value ?? 0));
  const bank = levelAudio('farm', false, { mode: 'quick', equipment: [] });
  assert.ok(bank.includes(SKIP_TAKE));
  for (const gentle of [false, true])
    assert.ok(recordedSet(log.events, state, gentle).files.includes(SKIP_TAKE));
  const mix = { version: 11, values: () => [] };
  const quick = groundTake(mix, 1, SKIP_TAKE, light);
  const deep = groundTake(mix, 2, SKIP_TAKE, heavy);
  if (!quick || !deep) assert.fail('Missing take');
  assert.ok(quick.pitch > deep.pitch);
  assert.ok((quick.seconds ?? 1) < (deep.seconds ?? 0));
  assert.ok((deep.seconds ?? 1) < 0.28);
  const impact = {
    at: 1.96,
    id: 'meat-slap',
    priority: 1.5,
    action: 'hit',
  } as const;
  const soft = groundTake(
    { version: 11, values: () => [impact] },
    2,
    SKIP_TAKE,
    heavy,
  );
  assert.ok(soft && soft.level < deep.level);
});

function beat(time: number): GameEvent {
  return {
    kind: 'crunch',
    foley: true,
    id: '1-skip-' + time,
    time,
    sound: SKIP_TAKE,
    value: 0.74,
    x: 4,
    y: 0,
  };
}

async function desk(t: TestContext) {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  const buffers = new Map(
    [SKIP_TAKE, 'gas-spring', 'gut-bomb', 'splat'].map((key) => [
      key,
      { duration: 1 },
    ]),
  );
  Object.assign(audio, { buffers });
  const state = createGame();
  state.contentVersion = 11;
  state.phase = 'landing';
  audio.tick(state);
  return { audio, context, buffers, tracks };
}

void test('the same dislodged pile cannot play a delayed vent over a rebound, but combinations and later vents survive', async (t) => {
  const { audio, context, buffers } = await desk(t);
  const vent: GameEvent = {
    kind: 'crunch',
    sound: 'gas-spring',
    time: 1,
    x: 4,
    y: 0,
  };
  audio.event(beat(1));
  audio.event(vent);
  audio.event({ ...vent, sound: SKIP_TAKE });
  assert.equal(context.starts.length, 1);
  const recoil = context.starts[0] ?? assert.fail('Missing recoil');
  assert.equal(recoil.buffer, buffers.get(SKIP_TAKE));
  assert.ok(recoil.stopAt - recoil.at < 0.28);
  assert.equal(recoil.output?.gain.ramps.at(-1)?.value, 0);
  audio.event({ ...vent, kind: 'synergy' });
  assert.equal(context.starts[1]?.buffer, buffers.get('gas-spring'));
  context.advance(1.2);
  audio.event(beat(1));
  assert.equal(context.live().length, 0);
  audio.event({ ...vent, time: 2 });
  assert.equal(context.live().length, 1);
});

void test('fresh ruptures, paid moves, mute and a missing buffer never get an extra attack or a late placeholder', async (t) => {
  const { audio, context, buffers, tracks } = await desk(t);
  const tone = t.mock.method(audio, 'note', () => {});
  audio.event({ kind: 'crunch', sound: 'gut-bomb', x: 4, y: 0 });
  audio.event(beat(1));
  assert.equal(context.starts.length, 1);
  context.advance(1.1);
  audio.event({ kind: 'crunch', move: true, sound: SKIP_TAKE, x: 4, y: 0 });
  audio.event(beat(2));
  assert.equal(context.starts.length, 2);
  context.advance(0.42);
  assert.equal(context.live().length, 1);
  audio.effects = false;
  audio.event(beat(3));
  audio.effects = true;
  buffers.delete(SKIP_TAKE);
  audio.event(beat(4));
  assert.equal(context.starts.length, 2);
  assert.equal(tone.mock.callCount(), 0);
  assert.deepEqual(tracks, []);
});
