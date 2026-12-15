import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, type GameState } from '../lib/game/game-state';
import type { BodyPose, CrashFrame } from '../lib/game/crash/frame';
import { replayEvent, replayFrame, replayLeadIn } from '../lib/game/replay';
import { boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';

const body: BodyPose = {
  id: 0,
  part: 'torso',
  x: 300,
  y: -70,
  angle: 0,
  w: 95,
  h: 45,
  alpha: 1,
  tint: 0xffffff,
  boss: false,
};
const wreck: CrashFrame = {
  time: 1,
  bodies: [body],
  focusId: body.id,
  focusX: body.x,
  focusY: body.y,
  velocityX: 125,
  velocityY: -12,
  kicks: 3,
  abilityReady: true,
  abilityAge: 11,
  havoc: 0,
  bossHits: 0,
  caption: 'LET ME DRIVE',
  flash: 0,
  synergy: '',
};
const start: GameState = {
  ...createGame(),
  phase: 'landing',
  phaseTime: 1,
  time: 12,
  sceneTime: 10,
  ability: 'ghost',
  wreck,
};

void test('possession waits for the exact recorded cut while the old camera subject keeps moving', () => {
  const moved = { ...body, x: 340, y: -78 };
  const ghost = { ...body, id: 1, part: 'ghost', x: 420, y: -105 };
  const next = {
    ...start,
    time: 12.5,
    sceneTime: 10.5,
    wreck: {
      ...wreck,
      time: 1.5,
      bodies: [moved, ghost],
      focusId: ghost.id,
      focusX: ghost.x,
      focusY: ghost.y,
      velocityX: 700,
      velocityY: -530,
      abilityReady: false,
      abilityAge: 0,
    },
  };
  const mid = replayFrame([start, next], 12.25).wreck;
  assert.equal(mid?.focusId, body.id);
  assert.equal(mid?.focusX, 320);
  assert.equal(mid?.focusY, -74);
  assert.equal(mid?.bodies.length, 1);
  assert.equal(mid?.velocityX, wreck.velocityX);
  assert.equal(mid?.velocityY, wreck.velocityY);
  assert.equal(replayFrame([start, next], 12.5).wreck?.focusId, ghost.id);
});

void test('camera velocity and pose hold through a teleport, missing body or a wreck part swapping identities', () => {
  for (const pieces of [
    [{ ...body, x: body.x + 121 }],
    [{ ...body, x: body.x + 20, part: 'cube' }],
    [],
  ]) {
    const next = {
      ...start,
      time: 12.5,
      sceneTime: 10.5,
      wreck: {
        ...wreck,
        time: 1.5,
        bodies: pieces,
        focusX: pieces[0]?.x ?? 500,
        velocityX: -800,
      },
    };
    const mid = replayFrame([start, next], 12.25).wreck;
    assert.equal(mid?.focusX, body.x);
    assert.equal(mid?.bodies[0]?.x, body.x);
    assert.equal(mid?.velocityX, 125);
  }
});

void test('kinematic interpolation preserves the earlier crash velocity until the instant a kick lands', () => {
  const next = {
    ...start,
    time: 12.5,
    sceneTime: 10.5,
    wreck: {
      ...wreck,
      time: 1.5,
      bodies: [{ ...body, x: 340 }],
      focusX: 340,
      kicks: 2,
      velocityX: 900,
      velocityY: -460,
    },
  };
  const mid = replayFrame([start, next], 12.25).wreck;
  assert.equal(mid?.focusX, 320);
  assert.equal(mid?.kicks, 3);
  assert.equal(mid?.velocityX, 125);
  assert.equal(mid?.velocityY, -12);
  assert.equal(replayFrame([start, next], 12.5).wreck?.velocityX, 900);
  const moving = { ...next, wreck: { ...next.wreck, kicks: 3 } };
  assert.equal(replayFrame([start, moving], 12.25).wreck?.velocityX, 512.5);
});

void test('a move taken during hit stop cannot drag a future pose into an earlier frozen frame', () => {
  const next = {
    ...start,
    time: 12.5,
    x: 340,
    phaseTime: 1,
    sceneTime: 10,
    wreck: {
      ...wreck,
      bodies: [{ ...body, x: 340, angle: 0.5 }],
      focusX: 340,
      caption: 'FORWARD ALL MAIL TO MY HEAD.',
      velocityX: 900,
      velocityY: -460,
      abilityReady: false,
      abilityAge: 0,
    },
  };
  const mid = replayFrame([start, next], 12.25);
  assert.equal(mid.time, 12.25);
  assert.equal(mid.sceneTime, 10);
  assert.equal(mid.x, start.x);
  assert.deepEqual(mid.wreck, wreck);
  assert.equal(replayFrame([start, next], 12.5), next);
});

void test('a future flap or roll cannot start a wing pose or rotation before the input frame', () => {
  const first: GameState = {
    ...createGame(),
    phase: 'flight',
    time: 1,
    sceneTime: 1,
    vx: 120,
    vy: -8,
  };
  const second = {
    ...first,
    time: 1.25,
    sceneTime: 1.25,
    flaps: 2,
    flapPose: 0.45,
    vx: 148,
    vy: -55,
  };
  const before = replayFrame([first, second], 1.125);
  assert.equal(before.flapPose, 0);
  assert.equal(before.vx, 120);
  assert.equal(before.vy, -8);
  const turn = {
    ...second,
    flipActive: true,
    flipProgress: 0.05,
    rotation: Math.PI * 0.1,
  };
  assert.equal(replayFrame([first, turn], 1.125).rotation, 0);
  assert.equal(replayFrame([first, turn], 1.25).rotation, turn.rotation);
});

void test('the last fraction of a completed roll keeps its judged body pose in sync with the rotation', () => {
  const first: GameState = {
    ...createGame(),
    phase: 'flight',
    time: 1,
    flipActive: true,
    flipProgress: 0.9,
    rotation: Math.PI * 1.8,
  };
  const second = {
    ...first,
    time: 1.1,
    flipActive: false,
    flipProgress: 0,
    rotation: 0,
    flips: 1,
  };
  const before = replayFrame([first, second], 1.05);
  assert.ok(Math.abs(before.flipProgress - 0.95) < 1e-9);
  assert.equal(before.flips, 0);
  assert.equal(before.flipActive, true);
  assert.equal(replayFrame([first, second], 1.1).flipProgress, 0);
});

void test('scrubbing from a later delivery never borrows future passengers, calls or costume changes', () => {
  const crew = boardingOrder('farm', 17);
  const caught = passGate(crew, 1.25, true, 0.5);
  const old: GameState = {
    ...createGame(),
    phase: 'flight',
    time: 4,
    phaseTime: 1,
    outfit: { hat: 'party', ponyId: 'pistachio' },
    crew,
  };
  const joined: GameState = {
    ...old,
    time: 4.25,
    phaseTime: 1.25,
    crew: caught,
  };
  const show = crashLineup(caught);
  const ready = { ...start, crew: caught, wreck: { ...wreck, show } };
  const end: GameState = {
    ...ready,
    time: 12.5,
    sceneTime: 10.5,
    outfit: { hat: 'space', ponyId: 'midnight' },
    wreck: {
      ...wreck,
      time: 1.5,
      show: {
        ...show,
        waiting: [],
        calls: 1,
        lastCall: { friend: 'eggatha', at: 1.5, stampede: false, bodyId: 7 },
      },
    },
  };
  const frames = [old, joined, ready, end];
  const original = structuredClone(frames);
  assert.equal(
    replayFrame(frames, 12.5).wreck?.show?.lastCall?.friend,
    'eggatha',
  );
  assert.deepEqual(replayFrame(frames, 12.4).wreck?.show, show);
  assert.equal(replayFrame(frames, 4.25).crew?.last?.friend, 'eggatha');
  assert.deepEqual(replayFrame(frames, 4.12).crew, crew);
  assert.deepEqual(replayFrame(frames, 4.12).outfit, old.outfit);
  assert.deepEqual(frames, original);
});

void test('events from before the retained window age normally instead of all firing again on the first frame', () => {
  const fresh = { kind: 'land' as const, time: 11.9, x: 77, y: 22 };
  const expired = { ...fresh, time: 3 };
  const frames = [start, { ...start, time: 12.25 }];
  assert.equal(replayEvent(expired, frames).sceneTime, 1);
  assert.deepEqual(replayLeadIn([expired, fresh], frames, 12), [
    { ...fresh, sceneTime: 9.9 },
  ]);
  assert.deepEqual(replayLeadIn([fresh], frames, 11.9), []);
});

void test('invalid scrub readings never produce NaN geometry, interpolation across attempts or a half-applied same-tick action', () => {
  const next = { ...start, time: 13, sceneTime: 11, x: 999, round: 1 };
  assert.equal(replayFrame([start, next], Number.NaN), start);
  assert.equal(replayFrame([start, next], 12.5), start);
  const action = { ...start, x: 45 };
  assert.equal(replayFrame([start, action, next], 12), action);
  assert.equal(replayFrame([start, action, next], -Infinity), start);
  assert.equal(replayFrame([start, action, next], Infinity), next);
  assert.throws(() => replayFrame([], 0), /No recorded frames/);
});

void test('an unchanged cast reuses stationary scenery and skips newly arriving props without freezing camera velocity', () => {
  const sign = { ...body, part: 'sign', id: Number.MIN_VALUE };
  let visits = 0;
  const arriving = {
    ...body,
    part: 'piano',
    get id() {
      visits++;
      return 27;
    },
  };
  const a = { ...start, wreck: { ...wreck, bodies: [body, sign] } };
  const b = {
    ...start,
    time: 13,
    sceneTime: 11,
    wreck: {
      ...wreck,
      time: 2,
      velocityX: 75,
      bodies: [{ ...body }, { ...sign, charred: true }, arriving],
    },
  };
  const mid = replayFrame([a, b], 12.5).wreck;
  assert.equal(mid?.velocityX, 100);
  assert.equal(mid?.bodies.length, 2);
  assert.equal(mid?.bodies[1]?.charred, undefined);
  assert.equal(visits, 0);
  assert.equal(mid?.bodies[1], sign);
  assert.equal(replayFrame([a, b], 13).wreck?.bodies[1]?.charred, true);
});

void test('reordered subnormal Rapier handles still interpolate by identity after another part disappears', () => {
  const seat = { ...body, id: Number.MIN_VALUE, x: 80 };
  const missing = { ...body, id: 2 * Number.MIN_VALUE, x: 350 };
  const a = { ...start, wreck: { ...wreck, bodies: [body, seat, missing] } };
  const b = {
    ...start,
    time: 13,
    sceneTime: 11,
    wreck: {
      ...wreck,
      time: 2,
      focusX: 320,
      bodies: [
        { ...seat, x: 120 },
        { ...body, x: 320 },
      ],
    },
  };
  const mid = replayFrame([a, b], 12.5).wreck;
  assert.equal(mid?.focusX, 310);
  assert.deepEqual(
    mid?.bodies.map((piece) => piece.x),
    [310, 100, 350],
  );
  assert.equal(mid?.bodies[2], missing);
  assert.equal(replayFrame([a, b], 13).wreck?.bodies.length, 2);
});
