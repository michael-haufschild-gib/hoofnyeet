import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { replayFrame } from '../lib/game/replay';
import { advanceFrame } from '../lib/game/session/frame-loop';
import { LiveMotion } from '../lib/game/session/motion';
import { jumpTarget, STEP, type GameState } from '../lib/game/simulation';
import { motionArena, reach } from './support/arena';
import { drop } from './support/landing';

async function runToFlight(t: TestContext, phone: boolean) {
  const { game, draw } = await motionArena(t, phone);
  reach(game, 'runup');
  game.pointerDown('pad-1-primary', 'primary', 'touch');
  for (let i = 0; i < 420 && game.state.x < jumpTarget(game.state).center; i++)
    advanceFrame(game, game.last + 1000 / 60);
  game.action('secondary');
  reach(game, 'flight');
  game.clock.reset();
  return { game, draw };
}

function reading(s: GameState, now: number) {
  return {
    at: now,
    x: s.wreck?.focusX ?? s.x,
    speed: s.wreck?.velocityX ?? s.vx,
    phase: s.phase,
    held: s.hitStop > 0,
  };
}

function travel(
  before: ReturnType<typeof reading>,
  after: ReturnType<typeof reading>,
) {
  const expected =
    ((after.at - before.at) * 0.0015 * (after.speed + before.speed)) / 2;
  return (after.x - before.x) / expected;
}

// The first four tenths after contact include the turn from flesh into
// loose parts. That change of costume must never drop a frame of travel.
for (const [hz, phone, drift] of [
  [60, false, true],
  [120, false, false],
  [144, false, false],
  [120, true, false],
  [144, true, false],
  [30, true, false],
] as const) {
  void test(`steady travel at ${hz}Hz ${phone ? 'touch' : 'mouse'} through flight, contact and a reskin`, async (t) => {
    const { game, draw } = await runToFlight(t, phone);
    const frames: ReturnType<typeof reading>[] = [];
    draw.mock.mockImplementation((s: GameState) => {
      frames.push(reading(s, game.last));
    });
    const jitter = [1.5, -0.9, 0.6, -1.2];
    for (let i = 0; i < hz * 6 && (game.state.wreck?.time ?? 0) < 0.4; i++) {
      const ms = 1000 / hz + (drift ? (jitter[i % 4] ?? 0) : 0);
      advanceFrame(game, game.last + ms);
    }
    const first = frames.findIndex((x) => x.phase === 'landing');
    assert.ok(first > hz * 1.4);
    for (let i = 2; i < frames.length; i++) {
      const a = frames[i - 1],
        b = frames[i];
      if (!a || !b || Math.abs(b.speed - a.speed) > 65) continue;
      // A wall stops her for an instant. She is one tick behind again on the
      // second frame after it.
      if (frames.slice(i - 2, i + 1).some((f) => f.held)) continue;
      const ratio = travel(a, b);
      assert.ok(
        Math.abs(1 - ratio) < 0.065,
        `#${i - first} travelled ${ratio} of the expected distance`,
      );
    }
    const rig = game.crash;
    if (!rig) assert.fail('missing physical landing');
    // The fractional pose never leaks back into physics or the saved reel.
    assert.deepEqual(game.state.wreck, rig.snapshot());
    assert.ok(game.frames.some((f) => f.wreck));
    for (const f of game.frames) {
      if (!f.wreck) continue;
      const tick = f.wreck.time / STEP;
      assert.ok(Math.abs(tick - Math.round(tick)) < 1e-7);
    }
  });
}

void test('possession keeps the new driver moving at the same instant as the old one', async (t) => {
  await initPhysics();
  const { state: s, wreck } = drop({
    version: 11,
    seed: 3,
    ability: 'ghost',
    catches: 0,
    impact: { vx: 900, vy: 385, disaster: 0 },
  });
  t.after(() => wreck.dispose());
  const motion = new LiveMotion();
  for (let i = 0; i < 30; i++) {
    const before = (s.wreck = wreck.snapshot());
    motion.capture(s);
    wreck.step(STEP);
    s.time += STEP;
    s.phaseTime += STEP;
    const now = (s.wreck = wreck.snapshot());
    if (now.focusId === before.focusId) continue;
    const prior = before.bodies.find((p) => p.id === now.focusId);
    if (!prior) assert.fail('New driver missing before possession');
    assert.ok(Math.abs(now.focusX - prior.x) > 1);
    const halfway = motion.view(s, STEP / 3);
    const w = halfway.wreck!;
    const held = w.bodies.find((p) => p.id === w.focusId);
    if (!held) assert.fail('Possessed body missing in the live paint');
    assert.equal(w.focusId, now.focusId);
    assert.ok(Math.abs(held.x - (prior.x + now.focusX) / 2) < 0.01);
    assert.ok(Math.abs(w.focusX - held.x) < 0.01);
    assert.ok(Math.abs(w.focusY - held.y) < 0.01);
    assert.equal(s.wreck, now);
    assert.equal(w.time, now.time);
    assert.ok(Math.abs(halfway.phaseTime - s.phaseTime + STEP / 2) < 1e-8);
    return;
  }
  assert.fail('No transfer on the first tumble');
});

void test('slow motion carries the last airborne stride into the solver without changing costumes early', async (t) => {
  const { game } = await runToFlight(t, false);
  // An unassisted bounce can miss the first obstacle entirely.
  // Capture up to the guaranteed disassembly beat and one more frame.
  while ((game.state.wreck?.time ?? 0) < 1.16)
    advanceFrame(game, game.last + 1000 / 60);
  const frames = game.frames;
  const first = frames.findIndex((f) => !!f.wreck);
  const land = frames[first]!,
    last = frames[first - 1]!;
  const middle = replayFrame(frames, (land.time + last.time) / 2);
  assert.equal(middle.phase, 'flight');
  assert.ok(middle.phaseTime > last.phaseTime);
  assert.ok(Math.abs(middle.x - (last.x + land.wreck!.focusX) / 2) < 1e-7);
  assert.equal(middle.distance, last.distance);
  assert.equal(middle.wreck, null);
  assert.equal(replayFrame(frames, land.time), land);
  // The solver exchanges the skin on an existing rotating torso.
  const changed = frames.findIndex((f) =>
    f.wreck?.bodies.some((b) => b.part === 'skeletal-torso'),
  );
  assert.ok(changed > first);
  const a = frames[changed - 1]!,
    b = frames[changed]!;
  const painted = replayFrame(frames, (a.time + b.time) / 2);
  const find = (s: GameState) =>
    s.wreck?.bodies.find((p) => p.id === a.wreck!.focusId);
  const torso = find(painted);
  assert.equal(torso?.part, 'torso');
  assert.equal(find(b)?.part, 'skeletal-torso');
  assert.ok(Math.abs(torso!.x - (find(a)!.x + find(b)!.x) / 2) < 1e-7);
  assert.equal(painted.wreck?.focusX, torso?.x);
});
