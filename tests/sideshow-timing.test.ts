import assert from 'node:assert/strict';
import test from 'node:test';
import { boardingOrder, GATE } from '../lib/game/catalogue/crew';
import { airHorn, checkRecruitment } from '../lib/game/crew/flight';
import { createGame } from '../lib/game/game-state';
import { SkyBeat } from '../lib/game/renderer/sideshow/rig';

void test('an early honk moves the scenery without inventing a duet or swallowing the later catch', () => {
  const state = createGame();
  const beat = new SkyBeat();
  state.phase = 'flight';
  state.crew = boardingOrder('candy', state.seed);
  state.phaseTime = GATE.first - 0.55;
  airHorn(state);
  state.phaseTime += 0.1;
  beat.sample(state, 1, false, 1, false);
  assert.ok(beat.horn > 0.9);
  state.phaseTime = GATE.first;
  state.flipActive = true;
  state.flipProgress = 0.5;
  checkRecruitment(state);
  beat.sample(state, 2, false, 1, false);
  assert.equal(beat.hit, 0);
  state.phaseTime += 0.63;
  beat.sample(state, 3, false, 1, false);
  assert.equal(beat.horn, 0);
  assert.equal(beat.duet, 0);
  assert.equal(beat.hit, 1);
  state.phaseTime = GATE.first + GATE.gap - 0.05;
  beat.sample(state, 4, false, 1, false);
  assert.equal(beat.hit, 0);
});

void test('a recorded duet does not appear before its crossing after jumping back through a hit stop', () => {
  const s = createGame();
  const beat = new SkyBeat();
  s.phase = 'flight';
  s.crew = boardingOrder('moon', s.seed);
  s.phaseTime = GATE.first;
  s.flipActive = true;
  s.flipProgress = 0.4;
  airHorn(s);
  checkRecruitment(s);
  s.phaseTime += 0.64;
  beat.sample(s, 15, false, 1, false);
  assert.equal(beat.duet, 1);
  const first = structuredClone(beat);
  beat.sample(s, 27, false, 1, false);
  assert.deepEqual(structuredClone(beat), first);
  s.phaseTime = GATE.first - 0.4;
  for (const reduced of [true, false]) {
    beat.sample(s, 31, reduced, 1, false);
    assert.equal(beat.duet, 0);
    assert.equal(beat.horn, 0);
    assert.equal(beat.hit, 0);
  }
});

void test('prelaunch feet follow recorded scene time across pause while the run seed changes the slower sway', () => {
  const s = createGame();
  const beat = new SkyBeat();
  s.phase = 'runup';
  s.sceneTime = 4.21;
  beat.sample(s, 11, false, 1, false);
  const pose = structuredClone(beat);
  beat.sample(s, 12, false, 1, false);
  assert.deepEqual(structuredClone(beat), pose);
  s.seed += 1;
  beat.sample(s, 12, false, 1, false);
  assert.notEqual(beat.sway, pose.sway);
  assert.equal(beat.march, pose.march);
  s.sceneTime += GATE.gap / 4;
  beat.sample(s, 12, false, 1, false);
  assert.ok(Math.abs(beat.march + pose.march) < 1e-9);
});
