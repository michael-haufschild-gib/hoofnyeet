import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { actAt, paradeSlot, STORM } from '../lib/game/acts/deluge';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import { initPhysics } from '../lib/game/crash';
import { Deluge } from '../lib/game/effects/deluge/stage';
import { until } from './support/encore';
import { drop } from './support/landing';
import { withMediumPrecision } from './support/medium-precision';

// Borrowed Farm. In the old picture a second Buttercup fell out of a
// perfectly empty sky while the real one was being punched in the face.
const seed = 1833620780;

async function road(t: TestContext) {
  await initPhysics();
  const { state, wreck } = drop({ version: 10, seed });
  const art = new Proxy<Record<string, Texture>>(
    {},
    {
      get(target, label: string) {
        return (target[label] ??= new Texture({
          source: new TextureSource({ label, width: 64, height: 64 }),
        }));
      },
    },
  );
  const stage = withMediumPrecision(() => new Deluge(art));
  t.after(() => {
    stage.dispose();
    Object.values(art).forEach((texture) => texture.destroy(true));
    wreck.dispose();
  });
  const shot: ArcadeShot = {
    w: 375,
    h: 570,
    top: 72,
    bottom: 532,
    x: 190,
    y: 312,
    zoom: 0.8,
    loupe: 42,
  };
  const frame = {
    budget: { density: 1 },
    world: { x: 0, y: 0 },
    reduced: false,
    gentle: false,
  };
  function draw(w: CrashFrame) {
    state.wreck = w;
    stage.draw(frame, state, shot);
    if (!stage.view.visible) return [];
    return stage.view.children
      .flatMap((view) => view.children)
      .filter((s): s is Sprite => s instanceof Sprite && s.visible)
      .map((s) => ({
        key: s.texture.source.label,
        x: s.x,
        y: s.y,
        size: Math.max(s.width, s.height),
        opacity: s.alpha * stage.view.alpha,
      }));
  }
  return { draw, state, wreck, shot, frame, stage };
}

void test('passing showers leave the scene, then replay with the same props and camera transform', async (t) => {
  const { draw, wreck, frame, stage } = await road(t);
  frame.world = { x: 284, y: -136 };
  const fast = {
    ...wreck.snapshot(),
    time: 0.63,
    focusX: 350,
    velocityX: 1700,
  };
  const before = draw(fast);
  const [props] = stage.view.children;
  assert.ok(props !== undefined && before.length > 0);
  const actors = [...props.children];
  const position = stage.view.position.clone();
  assert.deepEqual(draw({ ...fast, time: 14 }), []);
  assert.equal(stage.view.children.length, 0);
  assert.equal(props.parent, null);
  assert.ok(stage.view.position.equals(position));
  assert.deepEqual(draw(fast), before);
  assert.equal(stage.view.children[0], props);
  assert.ok(actors.every((actor, i) => actor === props.children[i]));
  frame.reduced = true;
  draw(fast);
  draw(fast);
  assert.equal(stage.view.children.length, 0);
  t.after(() => assert.ok(actors.every((actor) => actor.destroyed)));
});

void test('only old films drop the second cap at the foot of the sheep', async (t) => {
  const { draw, state, wreck } = await road(t);
  const still = { ...wreck.snapshot(), time: 4.44, velocityX: 0 };
  state.contentVersion = 9;
  const duplicate = draw(still).find((s) => s.key === 'offended-head');
  assert.ok(
    duplicate && Math.abs(duplicate.x - 241) < 2 && duplicate.size > 70,
  );
  state.contentVersion = 10;
  assert.ok(draw(still).every((s) => s.key !== 'offended-head'));
  for (let i = 0; i < STORM.count; i++) {
    if (paradeSlot(seed, i, 10)) continue;
    const time = STORM.start + i * STORM.gap + 0.84;
    assert.deepEqual(draw({ ...still, time }), []);
  }
  state.contentVersion = 9;
  assert.deepEqual(
    draw(still).find((s) => s.key === 'offended-head'),
    duplicate,
  );
  wreck.action('primary');
  until(wreck, 0.26);
  const tap = wreck.snapshot();
  assert.deepEqual(draw(tap), []);
  state.contentVersion = 8;
  assert.ok(draw(tap).some((s) => s.key === 'eyeball-right'));
});

void test('the wind follows road travel, stays behind the driver and stops with the wreck', async (t) => {
  const { draw, shot, frame, wreck } = await road(t);
  const fast = {
    ...wreck.snapshot(),
    time: 0.63,
    focusX: 350,
    velocityX: 1700,
  };
  const first = draw(fast);
  assert.ok(first.length >= 2 && first.length <= 4);
  for (const bit of first) {
    assert.equal(bit.key, 'droplet');
    assert.ok(bit.x + bit.size / 2 < shot.x - 42 && bit.size <= 32);
    assert.ok(bit.y > shot.top && bit.y < shot.bottom);
  }
  const next = draw({ ...fast, focusX: 460 });
  assert.ok(next[0] && first[0] && next[0].x < first[0].x - 12);
  const reverse = draw({ ...fast, focusX: -350, velocityX: -1700 });
  assert.ok(reverse.length > 0 && reverse.every((p) => p.x > shot.x + 42));
  assert.deepEqual(draw({ ...fast, velocityX: 0 }), []);
  assert.deepEqual(draw({ ...fast, time: 0.64 }), first);
  frame.budget.density = 0.38;
  const low = draw(fast);
  assert.ok(low.length < first.length);
  assert.deepEqual(low[0], first[0]);
  frame.reduced = true;
  assert.deepEqual(draw(fast), []);
});

void test('flecks leave the stage before reaching the controls', async (t) => {
  const { draw, shot, wreck } = await road(t);
  const fast = { ...wreck.snapshot(), time: 0.5, focusX: 350, velocityX: 1700 };
  shot.y = shot.bottom - 3;
  assert.deepEqual(draw(fast), []);
  shot.y = shot.top + 3;
  shot.x = 12;
  assert.deepEqual(draw(fast), []);
});

void test('spending a charge spits a gold tooth through a short bloody arc, even before the first wave', async (t) => {
  const { draw, wreck, shot, frame } = await road(t);
  wreck.action('primary');
  until(wreck, 0.21);
  assert.ok(draw(wreck.snapshot()).every((p) => p.key !== 'tooth'));
  wreck.action('secondary');
  until(wreck, 0.35);
  const paid = { ...wreck.snapshot(), velocityX: 0 };
  const launch = draw(paid);
  const tooth = launch.find((p) => p.key === 'tooth');
  assert.ok(tooth && tooth.x < shot.x - 42 && tooth.opacity > 0.65);
  assert.ok(launch.some((p) => p.key === 'droplet'));
  const fall = draw({ ...paid, time: 0.51 }).find((p) => p.key === 'tooth');
  assert.ok(fall && fall.x < tooth.x && fall.y > tooth.y);
  assert.deepEqual(draw({ ...paid, time: 0.73 }), []);
  assert.deepEqual(draw(paid), launch);
  shot.cutaway = 0.4;
  assert.deepEqual(draw(paid), []);
  shot.cutaway = undefined;
  frame.gentle = true;
  const gentle = draw({ ...paid, velocityX: 1900, focusX: 350 });
  assert.ok(gentle.some((p) => p.key === 'wing-right'));
  assert.ok(gentle.every((p) => p.key === 'wing-right' || p.key === 'tooth'));
  shot.y = shot.top + 3;
  assert.deepEqual(draw(paid), []);
});

void test('every booked gag stays in play without another Buttercup getting hit or sprinting away', async (t) => {
  const { draw, state, wreck } = await road(t);
  const still = { ...wreck.snapshot(), velocityX: 0 };
  const played = new Set<string>();
  for (let id = 0; id < 8192 && played.size < 11; id++) {
    if (!paradeSlot(id, 3, 10)) continue;
    const [name] = actAt(id, 3);
    if (played.has(name)) continue;
    state.seed = id;
    const sample = (since: number) =>
      draw({ ...still, time: STORM.start + 3 * STORM.gap + STORM.hit + since });
    const before = sample(-0.06);
    const after = sample(0.065);
    const faces = [...before, ...after].map((p) => p.key);
    assert.ok(
      before.some((p) => p.size > 34),
      name,
    );
    assert.ok(
      after.some((p) => p.size > 34),
      name,
    );
    assert.ok(
      !faces.includes('offended-head') && !faces.includes('surprisedHead'),
      name,
    );
    if (name === 'pastry') {
      assert.ok(before.some((p) => p.key === 'piglet'));
      assert.ok(after.some((p) => p.key === 'porkchop'));
    }
    if (name === 'brawl') {
      assert.ok(before.some((p) => p.key === 'ufo'));
      assert.ok(after.some((p) => p.key === 'brainRunner'));
    }
    assert.deepEqual(sample(-0.06), before);
    played.add(name);
  }
  assert.equal(played.size, 11);
});

void test('the exploding bow tie lands in the wing while the planet and the horse have centre stage', async (t) => {
  const { draw, state, wreck, shot } = await road(t);
  if (!state.bill) throw Error('No bill');
  state.bill = { ...state.bill, finale: 'invasion' };
  const still = { ...wreck.snapshot(), time: 7.89, velocityX: 0 };
  const eye = () => draw(still).find((p) => p.key === 'eyeball');
  state.contentVersion = 9;
  const vintage = eye();
  assert.ok(vintage && vintage.size > 90);
  state.contentVersion = 10;
  shot.face = { left: 132, right: 248, top: 197, bottom: 306 };
  const live = eye();
  assert.ok(live && live.size > 75);
  assert.ok(
    live.x - live.size * 0.5 >= shot.face.right + 6,
    JSON.stringify(live),
  );
  assert.ok(live.y - live.size * 0.5 > shot.top);
  assert.ok(live.x + live.size * 0.5 < shot.w);
  assert.ok(live.opacity > 0.92);
  shot.face = {
    left: live.x - 50,
    right: live.x + 50,
    top: live.y - 43,
    bottom: live.y + 43,
  };
  const behind = eye();
  assert.ok(behind && behind.x === live.x && behind.y === live.y);
  assert.ok(behind.size < live.size * 0.65, 'It ducks behind her face');
  state.contentVersion = 9;
  assert.deepEqual(eye(), vintage);
});
