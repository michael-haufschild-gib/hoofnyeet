import test from 'node:test';
import assert from 'node:assert/strict';
import { serialize } from 'node:v8';
import { createGame, STEP, type GameState } from '../lib/game/simulation';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { CONTENT_VERSION } from '../lib/game/content';
import { captureMotion, restoreMotion } from '../lib/game/sharing/body-motion';
import { restoreIncident } from '../lib/game/sharing/archive';

function sample() {
  const state = createGame();
  Object.assign(state, {
    phase: 'landing',
    seed: 127,
    landing: 'cartwheel',
    impactX: 3900,
    vx: 900,
    vy: 650,
    boss: true,
    reactive: true,
  });
  const crash = new CrashWorld(state);
  const frames: GameState[] = [createGame()];
  try {
    for (let tick = 0; tick <= 1650; tick++) {
      if (tick === 90 || tick === 610) crash.action('primary');
      if (tick === 311) crash.action('secondary');
      crash.step(STEP);
      if (tick % 4 === 0)
        frames.push({
          ...state,
          wreck: crash.snapshot(),
          time: STEP * (tick + 1),
        });
    }
    return {
      frames,
      duration: frames.at(-1)?.time ?? 0,
      events: [],
      contentVersion: CONTENT_VERSION,
    };
  } finally {
    crash.dispose();
  }
}
void test('an indexed film keeps precise Rapier handles, every paint change, scene order and all poses', async () => {
  await initPhysics();
  const original = sample();
  const body = original.frames[1]?.wreck?.bodies[1];
  if (!body) assert.fail('no body on the first landing tick');
  const first = original.frames[1];
  if (!first?.wreck) assert.fail('missing wreck');
  first.wreck.bodies.reverse();
  body.x = -0;
  body.y = Number.MIN_VALUE;
  body.angle = Math.PI / 9;
  body.charred = true;
  body.tint = 123;
  body.injury = 3;
  const untouched = structuredClone(original);
  const packed = captureMotion(original);
  if (!packed.motion) assert.fail('missing pose stream');
  assert.deepEqual(original, untouched);
  assert.ok(
    serialize(packed).byteLength < serialize(original).byteLength * 0.5,
  );
  const incident = {
    id: 'mock',
    created: 123,
    name: 'Physics',
    havoc: 340,
    distance: 152,
    ...packed,
  };
  const restored = restoreIncident(structuredClone(incident));
  assert.deepEqual(restored.recording, untouched);
  assert.equal(
    Object.is(
      restored.recording.frames[1]?.wreck?.bodies.find((b) => b.id === body.id)
        ?.x,
      -0,
    ),
    true,
  );
  assert.deepEqual(restoreMotion(packed.recording, packed.motion), untouched);
  assert.deepEqual(original, untouched);
});

void test('broken packed recordings fail by row, never yielding a partial wreck or changing the source', async () => {
  await initPhysics();
  const { motion, recording } = captureMotion(sample());
  if (!motion) assert.fail('missing pose stream');
  const unchanged = structuredClone(recording);
  const tiny = motion.stream.slice(0, 8);
  const bogus = motion.stream.slice();
  bogus[0] = motion.parts.length;
  for (const broken of [
    null,
    {},
    { ...motion, version: 2 },
    { ...motion, parts: [{ x: 1 }] },
    { ...motion, stream: tiny },
    { ...motion, stream: bogus },
    { ...motion, ends: motion.ends.slice(2) },
  ]) {
    assert.throws(() => restoreMotion(recording, broken), /incident/i);
  }
  assert.deepEqual(recording, unchanged);
});
void test('original archives and clips without wrecks remain ordinary recordings', () => {
  const original = { frames: [createGame()], duration: 0, events: [] };
  assert.equal(captureMotion(original).recording, original);
  assert.equal(restoreMotion(original, undefined), original);
  assert.equal(
    captureMotion({ ...original, contentVersion: CONTENT_VERSION }).motion,
    undefined,
  );
});
