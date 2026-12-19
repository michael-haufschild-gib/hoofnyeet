import assert from 'node:assert/strict';
import test from 'node:test';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { SCALE } from '../lib/game/crash/stage';
import { crashFace } from '../lib/game/equipment/expressions';
import { act, STEP, type GameState } from '../lib/game/simulation';
import { follow, singleRoll, takeoff } from './support/landing';

// One 15 Hz frame. A breakup can put all seven loose organs in contact
// with the pony on the very tick its feet meet the road.
function opening(state: GameState) {
  const wreck = new CrashWorld(state);
  try {
    for (let i = 0; i < 8; i++) wreck.step(STEP);
    const w = wreck.snapshot();
    const hits = w.carnage?.cues.filter((c) => c.contact);
    const sounds = wreck.drain().filter((e) => e.carnage?.contact);
    const hit = hits?.[0];
    const sound = sounds[0];
    if (!hit?.contact || !sound) assert.fail('Missing first impact');
    assert.equal(hits?.length, 1);
    assert.equal(sounds.length, 1);
    assert.equal(sound.carnage?.id, hit.id);
    const prop = w.bodies.find((b) => b.id === hit.propId);
    return {
      w,
      hit,
      load: hit.contact,
      prop: prop?.part,
      voice: eventAudio(sound)[0],
    };
  } finally {
    wreck.dispose();
  }
}

void test('Dentures keeps the skim, buckle and full splat over the loose jam and eyes', async () => {
  await initPhysics();
  const launch = takeoff('farm', 15, 'standard', 'centre', ['dentures']);
  launch.ability = 'dentures';
  const falls = ['skim', 'late', 'coast'].map((style) => {
    const state = follow(launch, 15, (s) => {
      if (style === 'coast' || !s.flaps || s.flapCooldown || s.vy <= 0) return;
      if (style === 'skim' ? s.y > -165 : s.vy > 130) act(s, 'primary');
    });
    const { w, hit, load, voice } = opening(state);
    assert.equal(load.rig, true, style);
    assert.equal(load.speed, state.vy / SCALE);
    assert.equal(load.grade, 1);
    assert.equal(hit.y, 0);
    assert.equal(hit.propId, undefined);
    assert.equal(w.carnage?.trauma, 2);
    return [voice, crashFace(w, false, 10)];
  });
  assert.deepEqual(falls, [
    ['hide-scrape', 'bruisedFace'],
    ['meat-slap', 'bruisedGrit'],
    ['gut-bomb', 'bruisedRoar'],
  ]);
});

void test('a rolling pony lands through the tail even with a platelet in its face', async () => {
  await initPhysics();
  const launch = takeoff('office', 15, 'standard');
  launch.seed = 54;
  const state = follow(
    launch,
    15,
    singleRoll((s) => s.vy > 0 && s.y >= -148),
  );
  assert.equal(state.crew?.entrails?.guest, 'platelet');
  const { w, hit, load, voice } = opening(state);
  assert.equal(load.rig, true);
  assert.equal(load.speed, state.vy / SCALE);
  assert.equal(w.bodies.find((b) => b.id === hit.bodyId)?.part, 'tail');
  assert.equal(w.carnage?.trauma, 2);
  assert.equal(w.havoc, 60, 'still credit the struck platelet once');
  assert.equal(voice, 'gut-bomb');
});

void test('a faster jam hit still wins against a featherlight lunar skim', async () => {
  await initPhysics();
  const launch = takeoff('moon', 15, 'standard', 'centre', ['dentures']);
  launch.ability = 'dentures';
  const state = follow(launch, 15, (s) => {
    if (s.flaps && !s.flapCooldown && s.vy > 0 && s.y > -120) act(s, 'primary');
  });
  const { w, load, prop } = opening(state);
  assert.equal(prop, 'jam');
  assert.ok(load.speed > state.vy / SCALE);
  assert.equal(load.rig, undefined);
  assert.equal(w.carnage?.trauma, 1);
  assert.equal(w.havoc, 7 * 60);
});

void test('a real head blow or hard collision with a photocopy survives touchdown', async () => {
  await initPhysics();
  for (const [ability, passive, prop, grade, trauma] of [
    ['spring', 'sheepish', 'sheep', 2, 4],
    ['carbon', 'eyes', 'surprisedHead', 2, 0],
    ['carbon', 'helmet', 'surprisedHead', 3, 0],
  ] as const) {
    const launch = takeoff('farm', 15, 'standard', 'centre', [
      passive,
      ability,
    ]);
    launch.ability = ability;
    const state = follow(launch, 15, () => {});
    const result = opening(state);
    assert.equal(result.prop, prop, passive);
    assert.equal(result.load.grade, grade);
    assert.ok(result.load.speed > state.vy / SCALE);
    assert.equal(result.w.carnage?.trauma ?? 0, trauma);
  }
});
