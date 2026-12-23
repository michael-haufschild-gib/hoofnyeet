import assert from 'node:assert/strict';
import test from 'node:test';
import { Texture } from 'pixi.js';
import { Spill } from '../lib/game/effects/viscera/spill';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { crashFace } from '../lib/game/equipment/expressions';
import { act, STEP } from '../lib/game/simulation';
import { strain } from '../lib/game/renderer/wreck/strain';
import { follow, takeoff } from './support/landing';
import { impactStage } from './support/impact-stage';
import { withMediumPrecision } from './support/medium-precision';

// Enter the real wreck with identical forward slide. Spending the three
// wings later sheds vertical speed without touching the solved velocities.
function landing(descent: 'skim' | 'late' | 'coast') {
  const state = follow(takeoff('farm', 15, 'standard'), 15, (s) => {
    if (descent === 'coast' || !s.flaps || s.flapCooldown || s.vy <= 0) return;
    if (descent === 'skim' ? s.y > -165 : s.vy > 130) act(s, 'primary');
  });
  const world = new CrashWorld(state);
  try {
    for (let n = 0; n < 10; n++) world.step(STEP);
    const w = world.snapshot();
    const hit = w.carnage?.cues.find((c) => c.contact);
    if (!hit?.contact?.rig) assert.fail('Missing first floor contact');
    return { w, hit, load: hit.contact };
  } finally {
    world.dispose();
  }
}

void test('three ordinary descents shear, buckle and flatten the rig without crushing the face', async () => {
  await initPhysics();
  function pressure(descent: Parameters<typeof landing>[0]) {
    const { w, load } = landing(descent);
    const ribs = w.bodies.find((b) => b.id === w.focusId);
    const head = w.bodies.find((b) => b.id === w.headId);
    if (!ribs || !head) assert.fail('Missing connected rig');
    const torso = strain(w, ribs);
    const jaw = strain(w, head);
    if (!torso || !jaw) assert.fail('Missing recoil');
    assert.equal(load.grade, 1);
    assert.equal(w.carnage?.trauma, 2);
    assert.ok(jaw.k > 0 && jaw.k < 0.42, 'keep the mouth readable');
    return { ...torso, slide: load.slide };
  }
  const skim = pressure('skim');
  const late = pressure('late');
  const coast = pressure('coast');
  assert.equal(skim.slide, late.slide);
  assert.equal(late.slide, coast.slide);
  assert.ok(skim.drag > skim.k, 'friction dominates a glancing landing');
  assert.ok(late.k > skim.k * 1.8, 'firm hit compresses the ribs');
  assert.ok(coast.k > late.k * 1.35 && coast.k > 0.5, 'full splat');
  assert.ok(coast.drag < skim.drag, 'less shear under full compression');
});

void test('the first camera kick follows the actual descent even on a coarse frame', async (t) => {
  await initPhysics();
  const { fx } = impactStage(t);
  function kick(style: Parameters<typeof landing>[0]) {
    const { hit } = landing(style);
    fx.reset();
    fx.event(
      { kind: 'crunch', x: hit.x, y: hit.y, carnage: hit, sceneTime: 2 },
      false,
      false,
    );
    return fx.shakeAt(2 + 1 / 15);
  }
  const skim = kick('skim');
  const late = kick('late');
  const coast = kick('coast');
  assert.ok(skim > 0 && late > 2 * skim && coast > late * 1.5);
  assert.ok(coast <= 5, 'the kick must already be settling');
});

void test('a glancing second hit does not erase the ribs underneath it between frames', async () => {
  await initPhysics();
  const { w, hit } = landing('coast');
  const ribs = w.bodies.find((b) => b.id === w.focusId);
  if (!w.carnage || !ribs) assert.fail('Missing crash');
  const tnt = {
    ...hit,
    id: 'second',
    bodyId: w.headId,
    at: hit.at + 10 * STEP,
    x: ribs.x + 22,
    y: ribs.y - 11,
    contact: { nx: 1, ny: 0, speed: 26, slide: 2, grade: 3 as const },
  };
  const pressure = (age: number, cues = [hit, tnt]) =>
    strain(
      { ...w, time: tnt.at + age, carnage: { ...w.carnage!, cues } },
      ribs,
    );
  const plant = pressure(STEP);
  assert.ok(
    plant && plant.k > 0.48,
    'the initial smash is still peaking at 100 ms',
  );
  assert.deepEqual(
    pressure(0),
    pressure(0, [hit]),
    'no skipped recoil at contact',
  );
  assert.deepEqual(
    pressure(0.075),
    pressure(0.075, [tnt]),
    'the new hit still peaks',
  );
  for (let i = 1; i < 9; i++) {
    const mixed = pressure(i * STEP);
    assert.ok(mixed && Math.abs(Math.hypot(mixed.x, mixed.y) - 1) < 0.0001);
    assert.ok(mixed.k > 0 && mixed.k <= plant.k);
  }
  assert.deepEqual(pressure(STEP), plant, 'same pose after a rewind');
});

void test('the same bruise stares, grits or howls on first contact, including gentle substitutes', async () => {
  await initPhysics();
  const falls = [landing('skim'), landing('late'), landing('coast')];
  const faces = (gentle: boolean, age: number) =>
    falls.map(({ w, hit }) =>
      crashFace({ ...w, time: hit.at + age }, gentle, 10),
    );
  assert.deepEqual(faces(false, 0.075), [
    'bruisedFace',
    'bruisedGrit',
    'bruisedRoar',
  ]);
  assert.deepEqual(faces(true, 0.075), ['furyFace', 'clenchFace', 'wailFace']);
  assert.deepEqual(faces(false, 0.45), [
    'bruisedFace',
    'bruisedFace',
    'bruisedFace',
  ]);
  assert.deepEqual(faces(false, 0.24), [
    'bruisedFace',
    'bruisedGrit',
    'bruisedGrit',
  ]);
});

void test('a firmer landing raises a larger splash behind the rig even at low density', async (t) => {
  await initPhysics();
  const keys = [
    'skidmark',
    'bloodCrown',
    'angrySteak',
    'splinter',
    'bloodshot',
    'clot',
  ];
  const spill = new Spill(
    Object.fromEntries(keys.map((key) => [key, Texture.WHITE])),
  );
  t.after(() => spill.dispose());
  const lens = {
    w: 320,
    h: 568,
    zoom: 0.74,
    world: { x: 0, y: 0 },
    gentle: false,
    reduced: false,
    budget: { density: 0.34 },
  };
  function draw(fall: ReturnType<typeof landing>) {
    const { hit, w } = fall;
    lens.world.x = lens.w / 2 - w.focusX * lens.zoom;
    const saved = JSON.stringify(hit);
    withMediumPrecision(() => spill.draw(w, lens));
    assert.equal(JSON.stringify(hit), saved);
    assert.equal(
      spill.meat.view.children.filter((p) => p.visible).length,
      0,
      'clear foreground',
    );
    const splash = spill.wet.view.children.find((p) => p.visible);
    if (!splash || !spill.wet.view.visible) return 0;
    const lowest = splash.y + splash.scale.y;
    assert.ok(Math.abs(lowest - hit.y) < 24, 'the liquid stands on the road');
    return splash.scale.y * lens.zoom;
  }
  const skim = landing('skim');
  const late = landing('late');
  const coast = landing('coast');
  assert.equal(draw(skim), 0);
  const firm = draw(late);
  const splat = draw(coast);
  assert.ok(firm > 30 && splat > firm * 1.3, 'readable, distinct splashes');
  assert.equal(spill.wet.view.children.length, 1, 'reuse one sheet');
  lens.reduced = true;
  assert.equal(draw(coast), 0);
  assert.ok(spill.track.view.children.some((p) => p.visible));
  lens.reduced = false;
  lens.gentle = true;
  spill.draw(coast.w, lens);
  assert.equal(
    spill.wet.view.visible ||
      spill.track.view.visible ||
      spill.spray.view.visible ||
      spill.meat.view.visible,
    false,
  );
  lens.gentle = false;
  lens.budget.density = 1;
  assert.equal(draw(coast), splat);
  assert.equal(draw(skim), 0, 'seeking to a skim clears the splash');
});
