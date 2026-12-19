import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { STEP, type GameState } from '../lib/game/simulation';
import { poseHorse } from '../lib/game/renderer/pony-rig';
import { paintBodies } from '../lib/game/renderer/wreck-layer';
import { theatre } from './renderer-theatre';
import { drop } from './support/landing';

async function mount(t: TestContext) {
  await initPhysics();
  const { r } = theatre(t);
  await r.load();
  const { state, wreck } = drop({ version: 10, passives: ['long'] });
  t.after(() => {
    wreck.dispose();
    r.dispose();
  });
  const s: GameState = { ...state, phase: 'flight', y: 0 };
  return { r, s, state, wreck };
}

void test('the suspiciously long neck lands on its actual shoulder and jaw sockets', async (t) => {
  const { r, s, wreck } = await mount(t);
  const w = wreck.snapshot();
  const head = w.bodies.find((x) => x.id === w.headId);
  const torso = w.bodies.find((x) => x.part === 'torso');
  if (!head || !torso) assert.fail('Missing attached head');
  for (const reduced of [false, true]) {
    r.reduced = reduced;
    poseHorse(r, s, s.time);
    const face = r.ponyParts.head;
    if (!face) assert.fail('Missing airborne face');
    assert.ok(
      Math.abs(face.x - (head.x - torso.x)) < 0.01,
      'jaw jumped ' + (head.x - torso.x - face.x),
    );
    assert.ok(
      Math.abs(face.y - (head.y - torso.y)) < 0.01,
      'neck jumped ' + (head.y - torso.y - face.y),
    );
    assert.equal(r.headwear.view.x, face.x);
    assert.equal(r.headwear.view.y, face.y);
  }
});

void test('the same strip of hide bends on takeoff, stays on the wreck and tears off with the head', async (t) => {
  const { r, s, state, wreck } = await mount(t);
  poseHorse(r, s, s.time);
  const neck = r.pony.getChildByLabel('long-neck');
  if (!neck) assert.fail('No hide between shoulder and head');
  assert.equal(neck.visible, true);
  assert.ok(
    r.pony.getChildIndex(neck) < r.pony.getChildIndex(r.ponyParts.head!),
  );
  const h = neck.getLocalBounds().height;
  assert.ok(h > 42);
  s.y = -520;
  s.vy = -640;
  s.phaseTime = 0.055;
  poseHorse(r, s, s.time);
  assert.notEqual(neck.getLocalBounds().height, h);
  const attached = wreck.snapshot();
  r.world.position.set(
    r.w / 2 - attached.focusX * r.zoom,
    r.h / 2 - attached.focusY * r.zoom,
  );
  state.wreck = attached;
  paintBodies(r, state, true);
  assert.ok(neck.parent === r.actors, 'Missing wreck bridge');
  assert.equal(neck.visible, true);
  for (let i = 0; i < 800; i++) {
    wreck.step(STEP);
    state.wreck = wreck.snapshot();
    if (state.wreck.bodies.some((b) => b.part === 'offended-head')) break;
  }
  paintBodies(r, state, true);
  assert.equal(neck.visible, false);
  state.wreck = attached;
  paintBodies(r, state, true);
  assert.equal(neck.visible, true);
  poseHorse(r, { ...s, equipment: [] }, s.time);
  assert.equal(neck.visible, false);
  poseHorse(r, s, s.time);
  assert.ok(neck.parent === r.pony, 'Missing airborne bridge');
  assert.ok(r.pony.getChildByLabel('long-neck') === neck);
});
