import assert from 'node:assert/strict';
import test from 'node:test';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { RHYTHM } from '../lib/game/catalogue/crash-show';
import { ESCALATION_AT } from '../lib/game/catalogue/escalation';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { createGame, STEP } from '../lib/game/simulation';

void test('the legacy seventh bounce cannot outrun the orchestra, even on a small phone at 15 Hz', async () => {
  await initPhysics();
  const s = createGame();
  Object.assign(s, {
    contentVersion: 7, // the seven-beat carriage on old courses
    seed: 127,
    phase: 'landing',
    landing: 'cartwheel',
    crew: boardingOrder('farm', 127),
    impactX: 6321,
    vx: 850,
    vy: 590,
  });
  const c = new CrashWorld(s);
  const bounceTimes = Array.from(
    { length: RHYTHM.count },
    (_, i) => RHYTHM.first + i * RHYTHM.gap,
  );
  const taps = [0, 0.42, 0.84, ...bounceTimes];
  let shot: CameraFrame | null = null;
  let seen = 0;
  try {
    for (let tick = 0; tick < 13.15 / STEP; tick++) {
      if (c.elapsed + 1e-6 >= (taps[0] ?? Infinity)) {
        c.action('primary');
        taps.shift();
      }
      c.step(STEP);
      if (tick % 8 || c.elapsed < ESCALATION_AT - 1) continue;
      const wreck = c.snapshot();
      s.wreck = wreck;
      shot = frameGame(s, 320, 568, shot, 8 * STEP);
      const beats = wreck.carnage?.cues.filter((cue) => cue.kind === 'landing');
      if (!beats) assert.fail('No sequence of landing beats');
      if (beats.length <= seen) continue;
      const beat = beats[seen++];
      if (!beat) assert.fail('Missing beat ' + seen);
      // The log and audio are fixed at the place where each beat happened.
      // At 15 Hz the audience may already be another 70 px down the course.
      assert.ok(
        Math.abs(beat.x - wreck.focusX) < 340,
        'beat ' + beat.stage + ' at ' + beat.x + ' left behind ' + wreck.focusX,
      );
      if (seen < 3) continue;
      const half = 160 / shot.zoom;
      assert.ok(Math.abs(wreck.focusX - shot.x) < half);
      assert.ok(
        Math.abs(beat.x - shot.x) + 180 < half,
        'both ends of the stage fit',
      );
    }
    assert.equal(seen, 5);
    const frame = c.snapshot();
    const origin = frame.carnage?.cues.find((cue) => cue.kind === 'landing');
    if (!origin) assert.fail('Missing landing');
    assert.ok(frame.focusX - origin.x > 1500, 'the wreck really travelled');
    assert.equal(frame.show?.perfect, 7);
  } finally {
    c.dispose();
  }
});

void test('a new orchestra drives independently and comes to rest even if the rider carries on', async (t) => {
  const { carriageX, landingStage } =
    await import('../lib/game/catalogue/encores/procession');
  const { drop } = await import('./support/landing');
  await initPhysics();
  const { wreck } = drop({
    version: 9,
    finale: 'carriage',
    seed: 127,
    quality: 0.99,
    speed: 310,
  });
  t.after(() => wreck.dispose());
  for (let i = 0; i < 14.3 / STEP; i++) {
    if (i % 21 === 0) wreck.action('primary');
    if (i % 26 === 0) wreck.action('secondary');
    wreck.step(STEP);
  }
  const shot = wreck.snapshot();
  const beats = shot.carnage?.cues.filter((c) => c.kind === 'landing');
  const first = beats?.[0];
  if (!first || !first.runout || !beats)
    assert.fail('Missing motorised carriage');
  assert.equal(beats.length, 5);
  for (const cue of beats)
    assert.ok(
      Math.abs(cue.x - carriageX(first, shot.focusX + 8033, cue.at)) < 0.1,
      'cue moved with rider',
    );
  const stopped = landingStage(shot);
  if (!stopped) assert.fail('Missing carriage');
  assert.ok(stopped.x > first.x + 600);
  assert.equal(stopped.x, carriageX(first, shot.focusX + 9200, shot.time + 5));
});
