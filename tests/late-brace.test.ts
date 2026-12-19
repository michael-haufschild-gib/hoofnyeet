import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { artGeometry, LEG_HIPS } from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import { casting } from '../lib/game/acts/casting';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { sceneRate } from '../lib/game/data/motion-clock';
import { frameShot, poseSubject } from '../lib/game/renderer/camera-stage';
import { plantHooves } from '../lib/game/renderer/pony-rig';
import { act, createClock, type GameState } from '../lib/game/simulation';
import { theatre } from './renderer-theatre';
import { takeoff } from './support/landing';

const screens = [
  { w: 1204, h: 534, captionInset: 44, hudInset: 148 },
  { w: 370, h: 600, captionInset: 60, hudInset: 174 },
  { w: 667, h: 310, captionInset: 38, hudInset: 80 },
];

async function floor(t: TestContext) {
  const { r } = theatre(t);
  await r.load();
  t.after(() => r.dispose());
  function draw(s: GameState, hz: number) {
    const rig = poseSubject(r, s, s.time, false, false, s.x);
    const bottom = frameShot(r, s, 1 / hz, s.time, rig);
    const before = r.pony.y;
    plantHooves(r, s, bottom);
    return r.pony.y - before;
  }
  // Project the supplied ink through the actual sprite transforms.
  function depth(key: string) {
    const p = r.ponyParts[key];
    if (!p) assert.fail('Missing ' + key);
    const art = key.includes('Leg')
      ? p.texture === r.ponyTexture('bentLeg')
        ? 'bentLeg'
        : 'straightLeg'
      : key;
    let low = -Infinity;
    for (const [u, v] of artGeometry(art).hull) {
      if (u === undefined || v === undefined)
        assert.fail('Missing ' + art + ' outline');
      const point = p.toGlobal({
        x: (u - p.anchor.x) * p.texture.width,
        y: (v - p.anchor.y) * p.texture.height,
      });
      low = Math.max(low, point.y - r.world.y);
    }
    return low;
  }
  return { r, draw, depth };
}

function falling(hz: number) {
  const s = takeoff('farm', hz, 'standard');
  s.bill = casting(s.seed, 0);
  const clock = createClock();
  const frame = () => clock.advance(s, 1 / hz, undefined, sceneRate);
  while (s.phase === 'flight' && (s.vy <= 0 || s.y < -180)) frame();
  assert.equal(s.phase, 'flight');
  return { s, frame };
}

void test('a descending shot measures the costumed pony only once', async (t) => {
  const { r, draw } = await floor(t);
  const { s } = falling(60);
  s.y = -520;
  const bounds = t.mock.method(r.pony, 'getBounds');
  draw(s, 60);
  assert.equal(bounds.mock.callCount(), 1);
});

void test('a late turn, wind or flap keeps every heel and the tail above the road', async (t) => {
  const { r, draw, depth } = await floor(t);
  const keys = [...LEG_HIPS.map(({ key }) => key), 'torso', 'tail'];
  for (const hz of [60, 120, 30, 15])
    for (const screen of screens)
      for (const at of [35, 56, 90, 135]) {
        Object.assign(r, screen, { initialized: false });
        const { s, frame } = falling(hz);
        let turned = false;
        while (s.phase === 'flight') {
          if (!turned && s.y > -at) {
            act(s, 'secondary');
            turned = true;
          } else if (turned && at === 56) {
            act(s, 'primary');
            act(s, 'secondary');
          }
          draw(s, hz);
          const crown = r.pony.getBounds().minY;
          assert.ok(
            crown >= screen.hudInset - 0.01,
            'top under HUD by ' + (screen.hudInset - crown),
          );
          for (const key of keys) {
            const sink = depth(key);
            assert.ok(
              sink < 0.01,
              key + ' below road by ' + sink + ' at ' + hz + ' Hz after ' + at,
            );
          }
          frame();
        }
        assert.ok(s.impactRotation > 0);
      }
});

void test('the incoming joints meet the actual first crash bodies at every rotation', async (t) => {
  await initPhysics();
  const { r, draw } = await floor(t);
  const { s } = falling(120);
  act(s, 'secondary');
  act(s, 'primary');
  act(s, 'secondary');
  s.y = -0.01;
  for (let i = 0; i < 48; i++) {
    s.flipProgress = (i % 24) / 24;
    s.rotation = s.flipProgress * 2 * Math.PI;
    Object.assign(r, screens[i % screens.length], {
      initialized: false,
      reduced: i >= 24,
    });
    draw(Object.freeze({ ...s }), 120);
    const crown = r.pony.getBounds().minY;
    assert.ok(
      crown >= r.hudInset - 0.01,
      'top under HUD by ' +
        (r.hudInset - crown) +
        ' at ' +
        (i % 24) * 15 +
        ' degrees',
    );
    const crash = new CrashWorld({
      ...s,
      phase: 'landing',
      y: 0,
      impactRotation: s.rotation,
      impactX: s.x,
    });
    try {
      let n = 0;
      for (const b of crash.snapshot().bodies.slice(0, 7)) {
        const key =
          b.part === 'straightLeg'
            ? LEG_HIPS[n++]?.key
            : b.part === 'surprisedHead'
              ? 'head'
              : b.part;
        if (!key) assert.fail('No joint for ' + b.part);
        const part = r.ponyParts[key];
        if (!part) assert.fail('No sprite for ' + key);
        const pos = part.toGlobal({
          x: 0,
          y: (0.5 - part.anchor.y) * part.texture.height,
        });
        const p = r.world.toLocal(pos);
        const error = Math.hypot(p.x - b.x, p.y - b.y);
        assert.ok(
          error < 0.1,
          key + ' jumps ' + error + ' at ' + (i % 24) * 15 + ' degrees',
        );
      }
      assert.equal(n, 4);
    } finally {
      crash.dispose();
    }
  }
});

function lateKick(hz: number, at: number) {
  const { s, frame } = falling(hz);
  while (s.y <= -at) frame();
  act(s, 'secondary');
  frame();
  let kick = 0;
  while (s.phase === 'flight') {
    const p = ponyPose(s, s.time);
    assert.equal(p.bodyAngle, 0);
    const coast = ponyPose(
      { ...s, flipActive: false, flapPose: 0, airAct: undefined },
      s.time,
    );
    kick = Math.max(
      kick,
      ...p.legs.map((v, i) => Math.abs(v - (coast.legs[i] ?? 0))),
    );
    frame();
  }
  return { kick, turn: s.impactRotation };
}

void test('a late roll still has its full turn and a distinct kick before the brace', () => {
  const roll = lateKick(120, 90);
  assert.ok(roll.turn > 2.5 && roll.kick > 1.5, JSON.stringify(roll));
  for (const hz of [15, 30, 60, 120]) {
    const twitch = lateKick(hz, 35);
    assert.ok(
      twitch.turn > 0.9 && twitch.kick > 0.45,
      hz + ' Hz ' + JSON.stringify(twitch),
    );
  }
});

void test('a fresh spring and earlier recordings keep their full moves near the road', () => {
  const s = takeoff('farm', 120, 'standard');
  act(s, 'secondary');
  const clock = createClock();
  for (let i = 0; i < 16; i++) {
    clock.advance(s, 1 / 120, undefined, sceneRate);
    assert.ok(s.vy < 0);
    for (const state of [s, { ...s, contentVersion: 9, vy: 210 }]) {
      const near = ponyPose({ ...state, y: -1 }, s.time);
      const clear = ponyPose({ ...state, y: -100 }, s.time);
      assert.deepEqual(near, clear);
    }
  }
});

void test('an inverted wind keeps its height as the jaw trades places with the tail', async (t) => {
  const { r, draw } = await floor(t);
  Object.assign(r, screens[0]);
  const s = takeoff('farm', 30, 'standard', 'centre', [
    'beans',
    'magnet',
    'tailwind',
    'flush',
  ]);
  s.ability = 'flush';
  s.bill = casting(s.seed, 0);
  const clock = createClock();
  let drop = 0;
  while (s.phase === 'flight') {
    if (s.vy > 0 && s.y > -35) {
      if (s.flipActive) act(s, 'primary');
      act(s, 'secondary');
    }
    if (s.vy > 0 && s.y > -160) {
      const move = draw(s, 30);
      if (s.y < -10) drop = Math.max(drop, move);
    }
    clock.advance(s, 1 / 30, undefined, sceneRate);
  }
  assert.ok(s.impactRotation > Math.PI);
  assert.ok(drop < 2, 'pulled down mid-turn by ' + drop);
});
