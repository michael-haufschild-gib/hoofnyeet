import assert from 'node:assert/strict';
import test from 'node:test';
import { ponyPose } from '../lib/game/art/pose';
import { passengerTake } from '../lib/game/crew/reactions';
import {
  boardingOrder,
  GATE,
  passGate,
  untilGate,
} from '../lib/game/catalogue/crew';
import { flightFace } from '../lib/game/equipment/expressions';
import { act, createGame, type GameState } from '../lib/game/simulation';

function crossing(progress: number | null, gates = 1): GameState {
  let crew = boardingOrder('farm', 711);
  let at = 0;
  for (let i = 0; i < gates; i++) {
    at = untilGate(i, 0) + (progress === null ? GATE.grace + 0.01 : 0);
    crew = passGate(crew, at, progress !== null, progress ?? 0);
  }
  return {
    ...createGame(),
    phase: 'flight',
    launched: true,
    reactive: true,
    phaseTime: at,
    time: 3 + at,
    crew,
    y: -410,
    vy: -75,
    vx: 585,
    flaps: 1,
  };
}

function reaction(s: GameState, age: number) {
  const frame = { ...s, phaseTime: s.phaseTime + age, time: s.time + age };
  const pose = ponyPose(frame, frame.time);
  const coast = ponyPose({ ...frame, crew: undefined }, frame.time);
  return { frame, face: flightFace(frame), pose, coast };
}

void test('a friend earns a wink and the cupid kit sends a kiss past the helmet', () => {
  const guest = crossing(0);
  assert.equal(reaction(guest, 0.04).face, 'grinFace');
  assert.equal(reaction(guest, 0.43).face, 'winkFace');
  guest.equipment = ['cupid'];
  assert.equal(reaction(guest, 0.2).face, 'smittenFace');
  const kiss = reaction(guest, 0.44);
  assert.equal(kiss.face, 'purseFace');
  assert.ok(kiss.pose.headX - kiss.coast.headX > 6);
  assert.ok(kiss.pose.headAngle - kiss.coast.headAngle > 0.18);
  assert.deepEqual(reaction(guest, 1).pose, reaction(guest, 1).coast);
});

void test('a flyby snaps the neck and forelegs back, then settles without shaking the camera', () => {
  const miss = crossing(null);
  const flinch = reaction(miss, 0.096);
  assert.equal(flinch.face, 'aghastFace');
  assert.ok(flinch.pose.headAngle - flinch.coast.headAngle < -0.34);
  const near = (x: typeof flinch.pose) => x.legs[3] ?? 0;
  assert.ok(near(flinch.pose) - near(flinch.coast) < -0.29);
  assert.equal(flinch.pose.bodyAngle, flinch.coast.bodyAngle);
  const ease = reaction(miss, 0.93);
  assert.deepEqual(ease.pose, ease.coast);
  assert.deepEqual(ponyPose(flinch.frame, flinch.frame.time), flinch.pose);
});

void test('three centre passes trumpet and roar while the two front knees trade places', () => {
  const crowd = crossing(0.5, 3);
  assert.equal(crowd.crew?.last?.stampede, true);
  assert.equal(reaction(crowd, 0.21).face, 'trumpetFace');
  assert.equal(reaction(crowd, 0.62).face, 'roarFace');
  const lead = (age: number) => {
    const { pose } = reaction(crowd, age);
    return (pose.legs[2] ?? 0) - (pose.legs[3] ?? 0);
  };
  assert.ok(lead(0.36) > 0.36);
  assert.ok(lead(0.48) < -0.36);
  assert.equal(reaction(crowd, 0.48).pose.folded & 12, 12);
});

void test('losing a seventh catch after an encore earns one flinch without moving any seats', () => {
  const s = crossing(0.5, 7);
  const caught = s.crew;
  if (!caught) assert.fail('Missing crew');
  const miss = (index: number) => {
    if (!s.crew) assert.fail('Missing crew');
    s.phaseTime = untilGate(index, 0) + GATE.grace + 0.001;
    s.crew = passGate(s.crew, s.phaseTime, false, 0);
    return reaction(s, 0.095);
  };
  const broken = miss(7);
  assert.equal(broken.face, 'aghastFace');
  assert.ok(broken.pose.headAngle < broken.coast.headAngle - 0.34);
  assert.ok(s.crew?.team === caught.team);
  assert.equal(passengerTake(miss(8).frame), undefined);
});

void test('a press on the crossing frame owns the reaction even when a passenger just boarded', () => {
  for (const action of ['primary', 'secondary'] as const) {
    for (const passes of [1, 3]) {
      const s = crossing(0.5, passes);
      const before = structuredClone(s);
      assert.ok(passengerTake(s));
      act(s, action);
      assert.equal(passengerTake(s), undefined);
      const played = reaction(s, 0.025);
      assert.deepEqual(played.pose, played.coast);
      assert.ok(passengerTake(before));
    }
  }
  const miss = crossing(null);
  miss.flaps = 0;
  assert.equal(flightFace(miss), 'aghastFace');
  act(miss, 'primary');
  assert.equal(flightFace(miss), 'puffFace');
});

void test('the next press owns the face and a replay seek cannot resurrect the last catch', () => {
  const { frame } = reaction(crossing(0.5), 0.16);
  assert.equal(flightFace(frame), 'shadesFace');
  act(frame, 'primary');
  assert.equal(flightFace(frame), 'furyFace');
  const pressed = reaction(frame, 0.083);
  assert.deepEqual(pressed.pose, pressed.coast);
  const before = reaction(crossing(0.5), -0.05);
  assert.equal(before.face, 'manicFace');
  assert.deepEqual(before.pose, before.coast);
  const rush = crossing(0.5, 3);
  const quiet = (s: GameState) => ponyPose(s, s.time, true);
  const { frame: live } = reaction(rush, 0.3);
  assert.deepEqual(quiet(live), quiet({ ...live, crew: undefined }));
  assert.equal(flightFace({ ...live, contentVersion: 9 }), 'shadesFace');
});
