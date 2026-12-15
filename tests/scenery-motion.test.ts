import assert from 'node:assert/strict';
import test from 'node:test';
import { PONY_BODY_Y } from '../lib/game/art/geometry';
import { crashLineup, stompCharge } from '../lib/game/catalogue/crash-show';
import { boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { SceneryMotion } from '../lib/game/effects/scenery/motion';
import {
  createGame,
  PHYSICS,
  STEP,
  stepGame,
  TRACK,
} from '../lib/game/simulation';

function at(vector: Float32Array, slot: number) {
  const value = vector[slot];
  if (value === undefined) assert.fail('Missing scenery coordinate');
  return value;
}

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.25, value + ' missed ' + expected);
}

function contact(x: number) {
  const s = createGame();
  s.phase = 'compression';
  s.speed = 260;
  s.x = x;
  s.y = TRACK.surface;
  s.quality = 1 - Math.abs(x - TRACK.trampoline) / (TRACK.width / 2);
  return s;
}

const desktop = { w: 1280, h: 614, zoom: 1.15, world: { x: -760, y: 534 } };

void test('compression pulls down at the bed, then the ripple leaves each actual strike on a shaken camera', () => {
  for (const x of [
    TRACK.trampoline - 81,
    TRACK.trampoline,
    TRACK.trampoline + 56,
  ]) {
    const s = contact(x);
    const m = new SceneryMotion();
    for (let i = 0; i < 28; i++) stepGame(s);
    m.sample(desktop, s);
    assert.ok(at(m.pulse, 3) < -0.1);
    close(at(m.pulse, 0) * m.span, desktop.world.x + x * desktop.zoom);
    close(at(m.pulse, 1) * m.span, desktop.world.y + s.y * desktop.zoom);
    for (let i = 0; i < 42; i++) stepGame(s);
    assert.equal(s.phase, 'flight');
    m.sample(desktop, s);
    close(at(m.pulse, 0) * m.span, desktop.world.x + x * desktop.zoom);
    close(
      at(m.pulse, 1) * m.span,
      desktop.world.y + TRACK.surface * desktop.zoom,
    );
    assert.ok(at(m.pulse, 3) > 0.5);
  }
});

void test('a real centred launch travels into the hills on short screens and tall phones before springing flat', () => {
  for (const [w, h] of [
    [1280, 614],
    [320, 479],
    [390, 729],
    [844, 287],
  ] as const) {
    const s = contact(TRACK.trampoline);
    s.phaseTime = TRACK.compressionTime;
    stepGame(s);
    const m = new SceneryMotion();
    const zoom = Math.min(w / 620, 1.15);
    const view = {
      w,
      h,
      zoom,
      world: { x: w * 0.46 - TRACK.trampoline * zoom, y: h - 56 },
    };
    const points = [];
    for (let i = 1; i <= 120; i++) {
      stepGame(s, STEP);
      m.sample(view, s);
      if (i === 12 || i === 42) points.push(at(m.pulse, 2) * m.span);
    }
    const [near = 0, far = 0] = points;
    assert.ok(near > 0.15 * Math.min(w, h));
    assert.ok(far - near > 0.28 * Math.min(w, h));
    assert.ok(far > 0.25 * h);
    assert.equal(at(m.pulse, 3), 0);
  }
});

void test('airborne wakes follow the body, widen on a judged catch and replay identically after a backward seek', () => {
  const s = createGame();
  s.phase = 'flight';
  s.launched = true;
  s.phaseTime = 1.4;
  s.x = 1140;
  s.y = PHYSICS.jetstreamAltitude;
  s.vx = 710;
  const m = new SceneryMotion();
  m.sample(desktop, s);
  const old = m.wake.slice();
  close(at(old, 0) * m.span, desktop.world.x + s.x * desktop.zoom);
  close(
    at(old, 1) * m.span,
    desktop.world.y + (s.y + PONY_BODY_Y) * desktop.zoom,
  );
  assert.ok(at(old, 3) > 0.4);
  s.crew = passGate(boardingOrder('farm', 1), 1.25, true, 0.51);
  m.sample(desktop, s);
  assert.ok(at(m.wake, 3) > at(old, 3) + 0.1);
  const saved = m.wake.slice();
  const capture = structuredClone(s);
  // Even a perfect catch and flapping must not turn the hills to jelly.
  s.y = -160;
  s.flapPose = 1;
  assert.equal(m.sample(desktop, s), false);
  assert.deepEqual(m.wake, new Float32Array(4));
  s.phaseTime = 7;
  s.y = -12;
  assert.equal(m.sample(desktop, s), false);
  capture.time = 9999;
  capture.paused = true;
  m.sample(desktop, capture);
  assert.deepEqual(m.wake, saved);
});

void test('landing, early miss, timed rebound and final stomp select their own contact and recorded clock', () => {
  const s = createGame();
  const m = new SceneryMotion();
  s.phase = 'landing';
  s.impactX = 1150;
  s.impactSpeed = 1220;
  s.phaseTime = 0.18;
  m.sample(desktop, s);
  close(at(m.pulse, 0) * m.span, desktop.world.x + s.impactX * desktop.zoom);
  assert.ok(at(m.pulse, 3) > 0.8);
  const show = crashLineup(boardingOrder('moon', 3));
  s.wreck = {
    show,
    bodies: [],
    time: 2.55,
    focusX: 1550,
    focusY: 0,
    abilityReady: false,
    abilityAge: 2,
    kicks: 0,
    havoc: 715,
    bossHits: 0,
    caption: '',
    flash: 0,
    synergy: '',
  };
  show.lastTap = { x: 1250, y: -81, at: 2.4, index: 0, grade: 'early' };
  assert.equal(m.sample(desktop, s), false);
  show.lastTap.grade = 'good';
  m.sample(desktop, s);
  const good = at(m.pulse, 3);
  assert.ok(good > 0.3);
  show.lastTap.grade = 'perfect';
  m.sample(desktop, s);
  assert.ok(at(m.pulse, 3) > good);
  close(at(m.pulse, 1) * m.span, desktop.world.y - 81 * desktop.zoom);
  show.stomp = {
    at: 14,
    x: 1390,
    y: -260,
    bodyId: 1,
    charge: stompCharge({ focusY: -260 }),
    strike: { at: 14.65, x: 1470, y: -26, energy: 1, points: 4000 },
  };
  s.wreck.time = 14.6;
  assert.equal(m.sample(desktop, s), false);
  s.wreck.time = 14.8;
  s.phase = 'replay';
  m.sample(desktop, s);
  close(at(m.pulse, 0) * m.span, desktop.world.x + 1470 * desktop.zoom);
  close(at(m.pulse, 1) * m.span, desktop.world.y - 26 * desktop.zoom);
  assert.ok(at(m.pulse, 3) > 1);
  s.wreck.time = 16;
  assert.equal(m.sample(desktop, s), false);
});
