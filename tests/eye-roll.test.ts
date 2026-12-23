import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  STEP,
  type GameState,
} from '../lib/game/simulation';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { replayFrame } from '../lib/game/replay';
import { CONTENT_VERSION } from '../lib/game/content';
import { until, untilGold } from './support/encore';

function flight(
  at: number,
  tapEvery = 18,
  flaps = 3,
  version = CONTENT_VERSION,
) {
  const s = createGame();
  startGame(s);
  s.contentVersion = version;
  s.reactive = true;
  const poses: GameState[] = [];
  let run = 0,
    used = 0,
    pressed = false;
  for (let tick = 0; tick < 3000; tick++) {
    if (s.phase === 'runup') {
      if (run++ % tapEvery === 0) act(s, 'primary');
      if (s.x >= Math.min(jumpTarget(s).center, jumpTarget(s).end - 15))
        act(s, 'secondary');
    }
    if (s.phase === 'flight') {
      if (!pressed && s.phaseTime >= at) {
        act(s, 'secondary');
        pressed = true;
      }
      if (used < flaps && s.phaseTime > 0.5 + used * 0.84) {
        act(s, 'primary');
        used++;
      }
      poses.push({ ...s, rings: s.rings.slice(), events: [] });
    }
    stepGame(s);
    if (s.phase === 'landing') break;
  }
  assert.equal(s.launched, true);
  return { s, poses };
}

void test('a centred third roll makes the witness blink at the crossing, not the press', () => {
  const { s, poses } = flight(3.92);
  const visit = s.crew?.witness;
  if (!visit?.verdict) assert.fail('No eyewitness');
  assert.equal(visit.verdict.won, true);
  assert.ok(Math.abs(visit.verdict.at - 4.35) <= STEP);
  assert.ok(Math.abs(visit.since - 3.15) <= STEP);
  assert.equal(s.events.filter((e) => e.sound === 'foley-cork').length, 1);
  assert.equal(s.events.filter((e) => e.sound === 'foley-shutter').length, 1);
  const before = poses.find((p) => p.phaseTime > 4.32);
  if (!before) assert.fail('Missing approach to witness');
  assert.equal(before.flipActive, true);
  assert.equal(before.crew?.witness?.verdict, undefined);
  const rewind = replayFrame(poses, before.time + 0.001);
  assert.equal(rewind.crew?.witness?.verdict, undefined);
  assert.equal(poses[0]?.crew?.witness, undefined);
  assert.ok(
    poses.some((p) => p.crew?.gate === 4 && p.crew.witness === visit),
    'fourth guest discarded the prize',
  );
  startGame(s);
  assert.equal(s.crew, undefined);
});

void test('a visible rider is a winning shot. Earlier rules need a centred roll, short flights get no judgement', async () => {
  await initPhysics();
  assert.equal(flight(4.26).s.crew?.witness?.verdict?.won, true);
  for (const [start, version] of [
    [4.26, 9],
    [Infinity, 9],
    [Infinity, 10],
  ] as const) {
    const { s } = flight(start, 18, 3, version);
    assert.equal(s.crew?.witness?.verdict?.won, false);
    assert.equal(
      s.events.some((e) => e.sound === 'foley-cork'),
      false,
    );
    const crash = new CrashWorld(s);
    try {
      assert.equal(crash.snapshot().eye, undefined);
    } finally {
      crash.dispose();
    }
  }
  const short = flight(Infinity, 72, 0, 9);
  assert.equal(short.s.crew?.witness, undefined);
  assert.equal(
    short.s.events.some((e) => e.sound === 'foley-shutter'),
    false,
  );
});

void test('a landing in the middle of a photo call still settles the last crossing', () => {
  // At this speed the third gate is cut short by ground contact.
  const { s, poses } = flight(Infinity, 53, 0);
  const witness = s.crew?.witness;
  assert.equal(poses.at(-1)?.crew?.witness?.verdict, undefined);
  assert.equal(witness?.verdict?.won, false);
  assert.equal(s.crew?.gate, 3);
  assert.equal(s.crew?.last?.points, 0);
  assert.equal(s.events.filter((e) => e.sound === 'foley-shutter').length, 1);
  assert.equal(s.events.filter((e) => e.sound === 'foley-cork').length, 0);
  const last = poses.at(-1)?.phaseTime;
  if (last === undefined) assert.fail('No last airborne frame');
  const saved = flight(last, 53, 0);
  assert.equal(saved.s.crew?.witness?.verdict?.won, true);
  assert.equal(saved.s.crew?.team.length, 1);
  assert.equal(saved.s.crew?.gate, 3);
});

void test('a won eye rolls on a real spring and the third accepted kick frees it once, without free havoc', async () => {
  await initPhysics();
  const c = new CrashWorld(flight(3.92, 18, 3, 7).s);
  try {
    const birth = c.snapshot();
    const eye = birth.eye;
    if (!eye) assert.fail('Missing optic nerve');
    assert.equal(
      birth.bodies.find((b) => b.id === eye.bodyId)?.part,
      'eyeball-right',
    );
    assert.equal(c.connectedBodies().has(eye.bodyId), true);
    c.action('primary');
    c.action('primary');
    assert.equal(c.snapshot().eye?.winds, 1);
    until(c, 0.42);
    c.action('primary');
    assert.equal(c.snapshot().eye?.winds, 2);
    until(c, 0.84);
    const before = c.snapshot();
    assert.equal(before.eye?.snapped, undefined);
    c.action('primary');
    const frame = c.snapshot();
    assert.equal(frame.eye?.winds, 3);
    assert.equal(frame.eye?.snapped, frame.time);
    assert.equal(frame.havoc, before.havoc);
    assert.equal(c.connectedBodies().has(eye.bodyId), false);
    assert.ok((c.pieces.get(eye.bodyId)?.body.linvel().x ?? 0) > 15);
    assert.equal(eye.winds, 0);
    assert.equal(eye.snapped, undefined);
    until(c, 3.6);
    assert.equal(c.snapshot().eye?.snapped, frame.time);
    assert.equal(c.drain().filter((e) => e.sound === 'foley-twang').length, 1);
  } finally {
    c.dispose();
  }
});

void test('the nerve lets go after two seconds, a change of rider or a missing eye', async () => {
  await initPhysics();
  const { s } = flight(3.92, 18, 3, 7);
  for (const exit of ['idle', 'swap', 'evict']) {
    const c = new CrashWorld(s);
    try {
      const eye = c.snapshot().eye;
      if (!eye) assert.fail('No prize');
      const ball = c.pieces.get(eye.bodyId);
      if (!ball) assert.fail('No ball');
      if (exit === 'swap') c.possess(c.head);
      if (exit === 'evict') c.retire(ball);
      until(c, exit === 'idle' ? 2.1 : 0.01);
      assert.equal(c.connectedBodies().has(eye.bodyId), false, exit);
      assert.equal(c.snapshot().eye?.winds, 0, exit);
      assert.equal(typeof c.snapshot().eye?.snapped, 'number', exit);
      assert.equal(
        c.drain().some((e) => e.sound === 'foley-twang'),
        false,
        exit,
      );
    } finally {
      c.dispose();
    }
  }
});

void test('the live witness winds on accepted bounces and releases the eye once on the third', async (t) => {
  await initPhysics();
  const { s } = flight(3.92);
  const crash = new CrashWorld(s);
  t.after(() => crash.dispose());
  const birth = crash.snapshot().eye;
  if (!birth) assert.fail('Missing live eye');
  assert.equal(crash.snapshot().kicks, 0);
  assert.equal(crash.snapshot().eye?.winds, 0);
  crash.action('primary');
  crash.action('primary');
  assert.equal(crash.snapshot().eye?.winds, 1);
  for (let i = 1; i < 3; i++) {
    untilGold(crash, i);
    assert.equal(crash.connectedBodies().has(birth.bodyId), true);
    crash.action('primary');
    crash.action('primary');
    assert.equal(crash.snapshot().eye?.winds, i + 1);
  }
  const third = crash.snapshot();
  assert.equal(third.eye?.snapped, third.time);
  assert.equal(crash.connectedBodies().has(birth.bodyId), false);
  assert.equal(birth.snapped, undefined);
  untilGold(crash, 3);
  crash.action('primary');
  assert.equal(crash.snapshot().eye?.snapped, third.time);
  assert.equal(
    crash.drain().filter((e) => e.sound === 'foley-twang').length,
    1,
  );
});
