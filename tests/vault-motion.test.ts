import { gallopToStar } from './support/takeoff';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ponyPose } from '../lib/game/art/pose';
import { BENT_LEG, LEG_HIPS, LEG_SIZE, heel } from '../lib/game/art/geometry';
import { neck } from '../lib/game/art/spine/timelines';
import { sceneRate } from '../lib/game/data/motion-clock';
import {
  act,
  createClock,
  createGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';

type Move = 'buck' | 'bite' | 'both';

function start(move: Move) {
  const s = createGame();
  s.phase = 'runup';
  s.reactive = true;
  gallopToStar(s);
  act(s, 'secondary');
  for (let i = 0; i < 20; i++) stepGame(s);
  if (move !== 'bite') act(s, 'primary');
  if (move !== 'buck') act(s, 'secondary');
  return s;
}

// Measure where the painting goes after the neck hinge rotates, independent
// of the underlying vault arc. A change in pitch alone can pull the jaw back.
function read(s: GameState) {
  const p = ponyPose(s, s.time);
  const base = ponyPose({ ...s, vault: undefined }, s.time);
  function head(pose: typeof p) {
    const c = Math.cos(pose.headAngle),
      sn = Math.sin(pose.headAngle);
    return {
      x: pose.headX + c * neck.dx - sn * neck.dy,
      y: pose.headY + sn * neck.dx + c * neck.dy,
    };
  }
  function tip(i: number) {
    const hip = LEG_HIPS[i],
      angle = p.legs[i];
    if (!hip || angle === undefined) assert.fail('Missing joint');
    const length = heel(p.folded & (1 << i) ? BENT_LEG : LEG_SIZE);
    return {
      x: hip.x - length * Math.sin(angle),
      y: hip.y + length * Math.cos(angle),
    };
  }
  const centre = head(p),
    rest = head(base);
  return {
    pitch: p.bodyAngle - base.bodyAngle,
    nod: p.headAngle - base.headAngle,
    tail: p.tailAngle - base.tailAngle,
    dx: centre.x - rest.x,
    dy: centre.y - rest.y,
    face: { x: centre.x + neck.x, y: centre.y + neck.y },
    near: tip(1),
    far: tip(0),
    front: tip(3),
    folded: p.folded,
  };
}

function phone(move: Move) {
  const s = start(move),
    clock = createClock();
  const frame = () => {
    clock.advance(s, 1 / 15, undefined, sceneRate);
    return read(s);
  };
  return { open: frame(), shut: frame(), returning: frame() };
}

void test('the close heel fires before the far one, folds under and lashes back through the first three phone frames', () => {
  const { open, shut, returning } = phone('buck');
  assert.ok(open.near.x < -85 && open.far.y > open.near.y + 37, 'first kick');
  assert.ok(shut.far.y < shut.near.y - 12, 'trailing kick');
  assert.ok(
    returning.near.x > open.near.x + 50 && (returning.folded & 2) === 2,
    'fold under',
  );
  assert.ok(open.pitch > 0.22 && returning.pitch < 0.06);
  assert.ok(
    open.nod < -0.4 && shut.nod > 0,
    'the neck checks the forward pitch',
  );
  assert.ok(open.tail > 0.62 && returning.tail < 0, 'tail overshoot');
});

void test('the bridle draws back and up, drives the jaw through the molar then recoils', () => {
  const { open, shut, returning } = phone('bite');
  assert.ok(open.dx < -5 && open.dy < -6 && open.nod < -0.4);
  assert.ok(
    shut.dx > 9 && shut.dy > 2 && shut.nod > 0.23,
    'hit the closing plates',
  );
  assert.ok(shut.dx - returning.dx > 11 && returning.nod < 0);
  assert.ok(
    open.front.x < 25 && shut.front.x > 78,
    'the tucked knee punches forward',
  );
  assert.ok((open.folded & 8) === 8 && !(shut.folded & 8));
});

void test('two thumbs keep the rear blow and the closing jaw independently readable', () => {
  const heel = phone('buck'),
    jaw = phone('bite'),
    both = phone('both');
  for (const k of ['open', 'shut'] as const) {
    assert.deepEqual(both[k].near, heel[k].near);
    assert.deepEqual(both[k].front, jaw[k].front);
    assert.ok(Math.abs(both[k].dx - jaw[k].dx) < 1);
    assert.ok(Math.abs(both[k].tail - heel[k].tail) < 0.04);
  }
  assert.ok(both.open.pitch - both.shut.pitch > 0.18);
  assert.ok(both.shut.dx - both.open.dx > 15);
});

void test('a fresh hit cocks the leg but a rapid follow-up pumps the same strike without reopening the jaws', () => {
  const s = start('both');
  for (let i = 0; i < 3; i++) stepGame(s);
  const load = read(s);
  assert.ok(load.near.x > -38 && load.front.x < 20);
  for (let i = 0; i < 26; i++) stepGame(s);
  const recoil = read(s);
  const receipt = s.vault;
  act(s, 'primary');
  act(s, 'secondary');
  assert.equal(s.vault?.heelAt, receipt?.heelAt);
  assert.equal(s.vault?.snapAt, receipt?.snapAt);
  const pump = read(s);
  assert.ok(pump.near.x < recoil.near.x - 38 && pump.dx > 7);
  for (let i = 0; i < 12; i++) stepGame(s);
  act(s, 'primary');
  act(s, 'secondary');
  for (let i = 0; i < 3; i++) stepGame(s);
  assert.ok(read(s).near.x > -38 && read(s).dx < 0);
});

void test('seeking across takeoff restores the same paw and the simplified gait retains its original reactions', () => {
  const s = start('both');
  while (s.phase === 'approach') stepGame(s);
  while (s.phase === 'compression' && s.phaseTime < 0.375) stepGame(s);
  act(s, 'primary');
  act(s, 'secondary');
  const before = JSON.stringify(s);
  const posed = ponyPose(s, s.time);
  assert.equal(JSON.stringify(s), before);
  const held = { ...s, sceneTime: s.time, time: 99, paused: true };
  for (let i = 0; i < 19; i++) stepGame(s);
  assert.equal(s.phase, 'flight');
  assert.deepEqual(ponyPose(held, held.sceneTime), posed);
  const jaw = read(s);
  assert.ok(jaw.dx > 6 && jaw.near.x < -75, 'the strike crosses the release');
  const still = ponyPose(s, s.time, true);
  assert.deepEqual(still, ponyPose({ ...s, contentVersion: 9 }, s.time));
  assert.equal(still.headX, 0);
  for (let i = 0; i < 34; i++) stepGame(s);
  assert.deepEqual(
    ponyPose(s, s.time),
    ponyPose({ ...s, vault: undefined }, s.time),
  );
});

void test('the far hind hoof props up the buck as the near knee cocks on the bed', () => {
  const s = start('buck');
  while (s.phase === 'approach') stepGame(s);
  for (let i = 0; i < 6; i++) stepGame(s);
  act(s, 'primary');
  for (let i = 0; i < 3; i++) stepGame(s);
  const load = read(s);
  assert.ok(load.far.y > load.near.y + 6, 'lift only the striking heel');
  assert.ok(load.near.x > load.far.x + 3, 'draw the near leg under the belly');
});

void test('an airborne command takes back the legs from a last-second double strike', () => {
  const s = start('both');
  while (s.phase === 'approach') stepGame(s);
  while (s.phase === 'compression' && s.phaseTime < 0.47) stepGame(s);
  act(s, 'primary');
  act(s, 'secondary');
  while (s.phase === 'compression') stepGame(s);
  act(s, 'primary');
  act(s, 'secondary');
  for (let i = 0; i < 12; i++) stepGame(s);
  const before = ponyPose(s, s.time);
  const resting = ponyPose({ ...s, flapPose: 0, flipActive: false }, s.time);
  assert.ok(
    before.legs.some(
      (angle, i) => Math.abs(angle - (resting.legs[i] ?? angle)) > 0.25,
    ),
    'fresh flap and roll',
  );
  act(s, 'secondary');
  assert.equal(s.airAct?.turn, 'wind');
  const wound = ponyPose(s, s.time);
  assert.ok(
    (before.legs[1] ?? 0) - (wound.legs[1] ?? 0) > 0.86,
    'rear heels fire',
  );
  assert.ok(
    (wound.legs[3] ?? 0) - (before.legs[3] ?? 0) > 0.86,
    'forefeet tighten',
  );
});

void test('the unweighted foreleg punches past the cheek throughout the closing stroke', () => {
  for (const move of ['bite', 'both'] as const) {
    const s = start(move);
    for (let i = 0; i < 18; i++) stepGame(s);
    for (let i = 18; i <= 30; i++) {
      const { front, face } = read(s);
      assert.ok(
        front.x > face.x + 15 && front.y > face.y,
        'tucked across head on tick ' + i,
      );
      stepGame(s);
    }
  }
});
