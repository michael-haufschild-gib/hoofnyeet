import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ROLLOUT_RATE } from '../lib/game/catalogue/encores/link';
import { Sprite } from 'pixi.js';
import { initPhysics } from '../lib/game/crash';
import { Riot } from '../lib/game/effects/riot/stage';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { until } from './support/encore';
import { drop } from './support/landing';
import { withMediumPrecision } from './support/medium-precision';
import { hecklers } from './support/hecklers';

async function ringside(t: TestContext) {
  await initPhysics();
  const { wreck: w } = drop({ version: 10 });
  t.after(() => w.dispose());
  const art = hecklers();
  const stage = withMediumPrecision(() => new Riot(art));
  t.after(() => stage.dispose());
  const frame = {
    w: 320,
    h: 560,
    zoom: 0.64,
    world: { x: 0, y: 275 },
    reduced: false,
    gentle: false,
    budget: { density: 0.37 },
  };
  function pose(now: CrashFrame) {
    frame.world.x = 160 - now.focusX * frame.zoom;
    stage.draw(frame, now);
    if (!stage.apron.visible) return [];
    return stage.apron.children
      .flatMap((parent) => parent.children)
      .filter(
        (p): p is Sprite =>
          p instanceof Sprite && p.visible && p.texture !== undefined,
      )
      .map((p) => ({
        key: p.texture.source.label,
        x: p.x,
        y: p.y,
        w: p.width * frame.zoom,
      }));
  }
  return { w, frame, pose, stage };
}

void test('the two cheap shots share a tiny sprite pool but punch from opposite sides of the jaw', async (t) => {
  const { w, frame, pose, stage } = await ringside(t);
  until(w, 1.23);
  w.action('primary');
  until(w, 1.32);
  const idle = w.snapshot();
  w.action('primary');
  w.action('secondary');
  until(w, 1.47);
  const live = w.snapshot();
  const head = live.bodies.find((b) => b.id === live.headId);
  if (!head) assert.fail('missing jaw');
  const picture = pose(live);
  const fist = picture.find((p) => p.key === 'knuckleSandwich');
  const gas = picture.find((p) => p.key === 'littleShit');
  assert.ok(fist && fist.w >= 45 && fist.x < head.x);
  assert.ok(gas && gas.w >= 45 && gas.x > head.x);
  assert.equal(picture.length <= 32, true);
  assert.equal(
    pose(idle).some(
      (p) => p.key === 'littleShit' || p.key === 'knuckleSandwich',
    ),
    false,
  );
  assert.deepEqual(pose(live), picture);
  frame.reduced = true;
  frame.gentle = true;
  const clean = pose(live);
  assert.equal(
    clean.some((p) => p.key === 'littleShit'),
    false,
  );
  assert.equal(clean.filter((p) => p.key === 'hoofsAngel').length, 1);
  assert.equal(clean.filter((p) => p.key === 'knuckleSandwich').length, 1);
  assert.deepEqual(pose({ ...live, time: live.time + 0.07 }), clean);
  assert.equal(
    pose({ ...live, time: live.time + 1.7 }).some(
      (p) => p.key === 'hoofsAngel' || p.key === 'knuckleSandwich',
    ),
    false,
  );
  stage.draw(frame, undefined);
  assert.equal(stage.apron.visible, false);
});

void test('a second punch or fart moves the running gag even on a slow frame, then lets go before the next swing', async (t) => {
  const { w, frame, pose } = await ringside(t);
  const { wreck: single } = drop({ version: 10 });
  t.after(() => single.dispose());
  for (const world of [w, single]) {
    until(world, 0.2);
    world.action('primary');
    until(world, 0.4);
    world.action('secondary');
    until(world, 0.6);
    world.action('primary');
    world.action('secondary');
    until(world, 0.8);
  }
  w.action('primary');
  w.action('secondary');
  const hands = w.snapshot().show?.antics;
  assert.equal(hands?.punchTaps, 2);
  assert.equal(hands?.fartTaps, 2);
  assert.equal(hands?.punches, 1);
  assert.equal(hands?.farts, 1);
  const shot = (now: CrashFrame) =>
    pose(now).filter(
      (p) => p.key === 'knuckleSandwich' || p.key === 'littleShit',
    );
  for (const hz of [120, 60, 15, 10]) {
    const at = 0.8 + ROLLOUT_RATE / hz;
    until(single, at);
    until(w, at);
    const base = shot(single.snapshot());
    const squeezed = shot(w.snapshot());
    assert.equal(squeezed.length, 2);
    for (const p of squeezed) {
      const old = base.find((part) => part.key === p.key);
      if (!old) assert.fail('Lost the first ' + p.key);
      const shift = Math.hypot(p.x - old.x, p.y - old.y) * frame.zoom;
      assert.ok(
        shift > (hz >= 60 ? 10 : hz === 15 ? 7 : 4),
        p.key + ' at ' + hz + ' Hz moved ' + shift,
      );
    }
  }
  const held = w.snapshot();
  const peak = shot(held);
  frame.reduced = true;
  assert.deepEqual(shot(held), shot(single.snapshot()));
  frame.reduced = false;
  until(single, 1.08);
  until(w, 1.08);
  assert.deepEqual(shot(w.snapshot()), shot(single.snapshot()));
  until(w, 1.4);
  assert.deepEqual(shot(w.snapshot()), []);
  assert.deepEqual(shot(held), peak);
});
