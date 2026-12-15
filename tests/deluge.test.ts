import test from 'node:test';
import assert from 'node:assert/strict';
import { actAt, STORM, stormTime } from '../lib/game/acts/deluge';
import { SceneryMotion } from '../lib/game/effects/scenery/motion';
import { EFFECT_AUDIO } from '../lib/game/catalogue/audio-assets';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { until } from './support/encore';

void test('the late show delivers six different slapstick acts before the boot and survives a backwards cut', () => {
  const acts = new Set();
  const choices = new Set();
  for (let seed = 0; seed < 8192; seed++) {
    const plan = Array.from({ length: STORM.count }, (_, i) => actAt(seed, i));
    const names = plan.map(([name]) => name);
    for (const name of names) acts.add(name);
    assert.equal(new Set(names).size, 6);
    choices.add(names.join('/'));
  }
  assert.equal(choices.size, 110);
  assert.equal(acts.size, 11);
  assert.equal(stormTime(STORM.start - STEP), undefined);
  for (let i = 5; i >= 0; i--) {
    const a = stormTime(STORM.start + STORM.gap * i + 0.84);
    assert.equal(a?.index, i);
    assert.ok(a && Math.abs(a.age - 0.84) < 1e-6);
  }
  assert.equal(stormTime(13.23), undefined);
});

void test('an idle player still sees every impact with its own preloaded sound on the exact physics tick', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({});
  t.after(() => wreck.dispose());
  until(wreck, 14);
  const sounds = wreck.drain();
  for (let i = 0; i < 6; i++) {
    const [, entry, hit] = actAt(state.seed, i);
    const at = STORM.start + i * STORM.gap;
    for (const [id, time] of [
      [entry, at + 0.17],
      [hit, at + STORM.hit],
    ] as const) {
      assert.ok(
        EFFECT_AUDIO.some((s) => s === id),
        id,
      );
      const recorded = sounds.filter(
        (e) => e.sound === id && Math.abs((e.time ?? 0) - time) <= STEP + 1e-7,
      );
      assert.equal(recorded.length, 1, id);
      assert.equal(recorded[0]?.freeze, 0, id);
    }
  }
  assert.equal(wreck.snapshot().show?.bounces, 0);
  assert.equal(wreck.snapshot().show?.stomp?.charge.points, 0);
});

void test('late boosts leave the paper scenery still during the burst, at rest and in a backwards seek', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 9 });
  t.after(() => wreck.dispose());
  const art = new SceneryMotion();
  const view = { w: 844, h: 390, world: { x: 0, y: 300 }, zoom: 1 };
  until(wreck, 2.1);
  wreck.action('primary');
  until(wreck, 2.31);
  wreck.action('secondary');
  until(wreck, 2.53);
  const saved = wreck.snapshot();
  assert.ok((saved.velocityX ?? 0) > 1000);
  until(wreck, 4.19);
  state.phase = 'landing';
  for (const frame of [saved, wreck.snapshot(), saved]) {
    state.wreck = frame;
    view.world.x = -frame.focusX + 410;
    assert.equal(art.sample(view, state), false);
    assert.deepEqual(art.wake, new Float32Array(4));
    assert.deepEqual(art.pulse, new Float32Array(4));
    state.phase = 'replay';
  }
});
