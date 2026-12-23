import test from 'node:test';
import assert from 'node:assert/strict';
import { actAt } from '../lib/game/acts/deluge';
import { initPhysics, type CrashFrame } from '../lib/game/crash';
import { bumperLift, VAN } from '../lib/game/catalogue/encores/road';
import { CarnageLog } from '../lib/game/crash/log';
import { Ambulance } from '../lib/game/crash/road/chase';
import { Visitor } from '../lib/game/crash/road/visitor';
import { SCALE } from '../lib/game/crash/stage';
import { compression } from '../lib/game/effects/rescue/load';
import { betweenBodies } from '../lib/game/replay';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

function near(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
}

function following(seed: number) {
  const { wreck } = drop({ seed, version: 11, catches: 0 });
  const prints: string[] = [];
  const frames: CrashFrame[] = [];
  try {
    for (let n = 0; n < 720; n++) {
      wreck.step(STEP);
      const events = wreck.drain();
      const w = wreck.snapshot();
      const a = w.road?.van;
      if (!a) continue;
      assert.ok(!w.bodies.some((b) => b.part === 'rescue'));
      frames.push(w);
      for (const e of events) {
        if (!e.sound?.startsWith('road-')) continue;
        prints.push(e.sound);
        const isFront = e.sound === 'road-front';
        if (!isFront && e.sound !== 'road-rear') continue;
        const m = isFront ? a.front : a.rear;
        if (!m) assert.fail('Missing wheel contact');
        near(m.at, w.time);
        near(m.x, e.x);
        near(m.y, e.y);
        near(m.axle, a.x + VAN.width * (isFront ? VAN.front : VAN.rear));
        const center =
          -VAN.width * (VAN.radius + (isFront ? bumperLift(a, w.time) : 0));
        assert.ok(
          Math.hypot(m.axle - w.focusX, center - w.focusY) <=
            VAN.radius * VAN.width + 43.001,
        );
        const cue = w.carnage?.cues.find(
          (c) => c.at === m.at && c.contact?.surface === 'tyre',
        );
        assert.ok(cue && cue.bodyId === m.victim);
        near(cue.x, m.x);
        near(cue.y, m.y);
      }
      if (a.clear) break;
    }
  } finally {
    wreck.dispose();
  }
  assert.deepEqual(prints, [
    'road-chase',
    'road-front',
    'road-rear',
    'road-clear',
  ]);
  return frames;
}

void test('the bumper, each axle and the rebound have separate physical causes, even on a stalled run', async () => {
  await initPhysics();
  for (const seed of [130, 17, 3]) {
    const frames = following(seed);
    const a = frames.at(-1)?.road?.van;
    assert.ok(a?.bumper && a.front && a.rear && a.release && a.clear);
    assert.ok(a.at < a.bumper.at && a.bumper.at < a.front.at);
    assert.ok(a.front.at < a.rear.at && a.rear.at < a.release);
    assert.ok(a.release < a.clear);
    assert.ok(a.rear.at - a.front.at >= 0.12);
    assert.equal(compression(frames[0]!), 0);
    assert.ok(frames.some((f) => compression(f) > 0.94));
    const free = frames.find((f) => f.time === a.release);
    assert.ok(free && (free.velocityY ?? 0) < -300);
    assert.ok(!free.show?.stomp);
    assert.equal(compression({ ...free, time: free.time + 0.3 }), 0);
  }
});

void test('seeking across a wheel strike moves the car without acquiring future blood, sound or pressure', async () => {
  await initPhysics();
  const frames = following(130);
  const i = frames.findIndex((f) => f.road?.van?.front);
  assert.ok(i > 0);
  const a = frames[i - 1]!,
    b = frames[i]!;
  const before = a.road?.van,
    after = b.road?.van;
  assert.ok(before && after?.front);
  const earlier = betweenBodies(a, b, 0.5).road?.van;
  if (!earlier) assert.fail('Missing vehicle between poses');
  assert.equal(earlier.front, undefined);
  near(earlier.x, (before.x + after.x) / 2);
  assert.equal(earlier.rear, undefined);
  assert.equal(before.front, undefined);
  const later = frames.find((f) => f.road?.van?.rear);
  assert.ok(later && later.time > b.time);
  assert.deepEqual(later.road?.van?.front, after.front);
});

void test('a high jump clears every wheel and a missed visitor can only hit the ground', async () => {
  await initPhysics();
  const { wreck, state } = drop({ version: 11, seed: 130 });
  try {
    const log = new CarnageLog(state, wreck);
    const v = new Ambulance(wreck, log);
    const g = new Visitor(wreck, log, 130, 0);
    wreck.focus.setTranslation(
      { x: wreck.focus.translation().x, y: -50 },
      true,
    );
    const velocity = wreck.focus.linvel();
    for (let n = 0; n < 720; n++) {
      wreck.elapsed += STEP;
      v.step(wreck, log, STEP);
      if (!g.pose.hit) g.step(wreck, log, STEP);
    }
    assert.equal(v.pose.front, undefined);
    assert.equal(v.pose.rear, undefined);
    assert.equal(v.pose.release, undefined);
    assert.deepEqual(wreck.focus.linvel(), velocity);
    assert.equal(g.pose.hit?.y, 0);
    assert.equal(g.pose.hit?.victim, undefined);
    assert.equal(log.trauma, 0);
    assert.equal(log.carnage.length, 0);
    assert.deepEqual(
      log.drain().map((e) => e.sound),
      ['road-chase', actAt(130, 0)[1], 'road-clear'],
    );
  } finally {
    wreck.dispose();
  }
});

void test('all eleven throws transfer momentum once, at the recorded point and along the actual normal', async () => {
  await initPhysics();
  const { wreck, state } = drop({ version: 11, seed: 130 });
  const seen = new Set<string>();
  try {
    for (let i = 0; i < 11; i++) {
      const log = new CarnageLog(state, wreck);
      const [role, entrance, hit] = actAt(state.seed, i);
      const g = new Visitor(wreck, log, state.seed, i);
      const p = g.pose;
      seen.add(role);
      assert.deepEqual(
        log.drain().map((e) => e.sound),
        [entrance],
      );
      const sign = i % 2 ? 1 : -1;
      const lip = p.x + sign * 89;
      wreck.focus.setTranslation({ x: lip / SCALE, y: p.y / SCALE }, true);
      wreck.focus.setLinvel(
        { x: p.vx / SCALE - sign * 19, y: p.vy / SCALE },
        true,
      );
      const old = wreck.focus.linvel().x;
      const before = p.vx;
      wreck.elapsed += STEP;
      g.step(wreck, log, STEP);
      assert.ok(p.hit?.victim === wreck.focus.handle, role);
      assert.ok((wreck.focus.linvel().x - old) * sign > 0, role);
      assert.ok((p.vx - before) * sign < 0, role);
      const cue = log.carnage[0];
      assert.ok(cue?.contact);
      assert.equal(cue.contact.surface, role);
      near(cue.contact.nx, -p.hit.nx);
      near(cue.x, p.hit.x + wreck.origin);
      near(cue.y, p.hit.y);
      for (let t = 0; t < 90; t++) {
        wreck.elapsed += STEP;
        g.step(wreck, log, STEP);
      }
      assert.equal(log.carnage.length, 1);
      const events = log.drain();
      assert.deepEqual(
        events.map((e) => e.sound),
        [hit],
      );
      assert.ok(events[0]?.storm);
      near(events[0].x, cue.x);
    }
    assert.equal(seen.size, 11);
  } finally {
    wreck.dispose();
  }
});
