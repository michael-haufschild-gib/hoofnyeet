import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture } from 'pixi.js';
import { artFoot } from '../lib/game/art/geometry';
import type { CarnageCue, ContactLoad } from '../lib/game/catalogue/escalation';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { controlledBody } from '../lib/game/catalogue/wreck';
import { RoadInk } from '../lib/game/effects/slapstick/road-ink';
import { createGame } from '../lib/game/game-state';
import { theatre } from './renderer-theatre';
import { pile } from './support/marker';

function impact(load: Partial<ContactLoad> = {}, seed = 1): CarnageCue {
  return {
    id: 'scrape',
    kind: 'impact',
    at: 0,
    x: 310,
    y: 0,
    world: 'noon',
    seed,
    power: 1.7,
    contact: { grade: 2, nx: 0, ny: 1, speed: 14, slide: 12, ...load },
  };
}

function camera() {
  return {
    w: 720,
    h: 570,
    zoom: 1,
    cameraX: 360,
    world: { x: 0, y: 403 },
    captionInset: 30,
    budget: { density: 1 },
    gentle: false,
    reduced: false,
  };
}

function actors(road: RoadInk) {
  return road.view.children.filter(
    (p): p is Sprite => p instanceof Sprite && p.visible,
  );
}

function stage(t: TestContext) {
  const names = [
    'skidmark',
    'clot',
    'droplet',
    'bloodCrown',
    'splat',
    'tongueBed',
    'bloodshot',
    'eyeball',
    'sausage',
    'splinter',
    'upperPlate',
    'lowerPlate',
    'tooth',
    'elbowBone',
    'fist',
    'openPalm',
    'thumbsup',
    'heart',
    'brain',
  ];
  const art = Object.fromEntries(
    names.map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  const road = new RoadInk(art);
  t.after(() => {
    road.dispose();
    for (const image of Object.values(art)) image.destroy();
  });
  const s = createGame();
  const w = pile();
  const lens = camera();
  s.wreck = w;
  s.phase = 'landing';
  s.launched = true;
  const draw = (at: number, ...cues: CarnageCue[]) => {
    w.time = at;
    w.carnage = { cues, attachments: [] };
    road.draw(s, lens);
    return actors(road);
  };
  return { road, s, w, lens, draw };
}

function part(all: Sprite[], label: string) {
  const actor = all.find((p) => p.texture.label === label);
  if (!actor) assert.fail('Missing ' + label);
  return actor;
}

function photo(list: Sprite[]) {
  return list.map((p) => [
    p.texture.label,
    p.x,
    p.y,
    p.scale.x,
    p.scale.y,
    p.rotation + 0,
    p.tint,
    p.alpha,
  ]);
}

void test('solved v11 contacts replace the old streak below the signs and actor, with no road act on older films or missed jumps', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  await r.prepareLevel('noon', 'buttercup');
  const fx = r.carnageEffects;
  const old = fx.behind.getChildByLabel('persistent-blood-smears');
  if (!old) assert.fail('Legacy stain layer must still be available');
  const lane = fx.road.view;
  assert.ok(r.world.getChildIndex(lane) > r.world.getChildIndex(r.track));
  assert.ok(r.world.getChildIndex(lane) < r.world.getChildIndex(r.decor));
  assert.ok(r.world.getChildIndex(lane) < r.world.getChildIndex(r.actors));
  const { s, w, lens } = stage(t);
  w.time = 0.23;
  w.carnage = { cues: [impact()], attachments: [] };
  fx.update(s, lens);
  const first = actors(fx.road);
  assert.equal(old.visible, false);
  assert.ok(part(first, 'heart').y > 0);
  for (const contentVersion of [7, 8, 9, 10]) {
    s.contentVersion = contentVersion;
    fx.update(s, lens);
    assert.ok(old.visible && !lane.visible);
  }
  s.contentVersion = 11;
  for (const miss of ['early', 'late', 'post'] as const) {
    w.jumpMiss = miss;
    fx.update(s, lens);
    assert.ok(old.visible && !lane.visible);
  }
  delete w.jumpMiss;
  lens.gentle = true;
  fx.update(s, lens);
  assert.equal(lane.children.length, 0);
  lens.gentle = false;
  fx.update(s, lens);
  assert.ok(first.every((p) => p.parent === lane));
  fx.reset();
  assert.ok(!lane.visible && !lane.children.length);
});

void test('the wet edge takes the signed road speed while the first shoulder stays put', (t) => {
  const { draw, lens } = stage(t);
  const brush = (slide: number, age: number, speed = 6.8) => {
    const list = draw(age, impact({ rig: true, grade: 1, speed, slide }));
    const streak = part(list, 'skidmark');
    return {
      x: streak.x,
      left: streak.x - streak.width * 0.5,
      right: streak.x + streak.width * 0.5,
      turned: streak.scale.x < 0,
      height: streak.height,
      wet: list.some((p) => p.texture.label === 'clot'),
    };
  };
  const first = brush(27, 0.13),
    far = brush(27, 0.59),
    back = brush(-27, 0.59);
  assert.ok(first.x > 310 && far.x > first.x);
  assert.ok(Math.abs(first.left - far.left) < 1e-7);
  assert.equal(back.turned, true);
  assert.equal((far.x + back.x) / 2, 310);
  assert.equal(far.x, brush(27, 2).x);
  assert.ok(brush(15, 0.59).right < far.right);
  const skim = brush(27, 0.59, 3.1),
    heavy = brush(27, 0.59, 5.1);
  assert.ok(
    !skim.wet &&
      heavy.wet &&
      skim.height < heavy.height &&
      heavy.height < far.height,
  );
  lens.world.x = -far.right + 10;
  assert.equal(
    brush(27, 0.59).x,
    far.x,
    'a visible tip survives an offscreen contact',
  );
  lens.world.x -= 500;
  assert.equal(draw(1, impact()).length, 0);
});

void test('the latest airborne collision makes no mark before its own gravity-dependent touchdown', (t) => {
  const { s, draw } = stage(t);
  const cue = { ...impact({ speed: 0, slide: 10 }), x: 190, y: -105 };
  assert.deepEqual(draw(0.1, cue), []);
  const air = draw(0.4, cue);
  assert.equal(air.length, 1);
  const drop = part(air, 'droplet');
  assert.ok(Math.abs(drop.y + 105 - 420 * 0.4 ** 2) < 1e-7);
  assert.ok(drop.x > cue.x);
  const near = part(draw(0.499, cue), 'droplet').x;
  const touch = draw(0.501, cue);
  const mark = part(touch, 'clot');
  assert.ok(mark.x > near && mark.x - near < 1);
  assert.ok(part(touch, 'bloodCrown').y < 5);
  const side = (speed: number) =>
    part(
      draw(0.51, {
        ...impact({ nx: 1, ny: 0, speed, slide: 0 }),
        y: -105,
      }),
      'clot',
    ).x;
  assert.ok(
    side(11) > 310 && side(31) < 310,
    'a head-on blow throws the jet back',
  );
  s.mod = { ...s.mod, gravity: 0.25 };
  assert.deepEqual(draw(0.55, cue), []);
  assert.ok(part(draw(0.91, cue), 'droplet').y < 0);
  assert.ok(part(draw(1.01, cue), 'clot').x > near);
});

void test('a low scrape and a grounded uppercut squeeze blood from the driver only while it touches the track', (t) => {
  const { w, draw } = stage(t);
  w.focusId = 12;
  const head = controlledBody(w);
  if (!head) assert.fail('Missing driver');
  const grounded = -artFoot(head.part, head.w, head.h, head.angle);
  head.x = w.focusX = 100;
  head.y = w.focusY = grounded;
  w.velocityX = 534;
  const hit = impact({ slide: 0, grade: 1 });
  assert.deepEqual(draw(2), []);
  assert.ok(part(draw(2, hit), 'skidmark').x < head.x);
  w.velocityX = -534;
  assert.ok(part(draw(2, hit), 'skidmark').x > head.x);
  w.velocityX = 0;
  w.show = {
    waiting: [],
    calls: 0,
    bounces: 0,
    perfect: 0,
    volunteers: 0,
    antics: { ...quiet, gloveAt: 2, punchAt: 2, punches: 1 },
  };
  const sweep = () => draw(2.1, hit);
  assert.ok(part(sweep(), 'bloodCrown').x > head.x);
  head.y = w.focusY = grounded - 20;
  assert.deepEqual(
    sweep().map((p) => p.texture.label),
    ['splat'],
  );
  head.y = w.focusY = grounded;
  assert.deepEqual(
    draw(2.4, hit).map((p) => p.texture.label),
    ['splat'],
  );
});

void test('the trailing skin can scrape while the jaw is airborne, then loses the pull when severed', (t) => {
  const { draw, w } = stage(t);
  w.focusId = 12;
  const head = controlledBody(w);
  if (!head) assert.fail('Missing driver');
  head.y = w.focusY = -126;
  w.velocityX = 410;
  w.tumble = {
    bones: { ribs: 0, limbs: [] },
    tear: { kind: 1, leg: 0, level: 2, opened: 0.22, at: 0.72, bites: 0 },
    x: 184,
    y: -34,
    angle: 0.51,
    spin: 2,
    hinges: [],
  };
  const hit = impact({ grade: 1, slide: 0 });
  assert.ok(part(draw(1.3, hit), 'skidmark').x > head.x);
  w.velocityX = 0;
  assert.equal(draw(1.32, hit)[1]?.texture.label, 'splat');
  w.velocityX = 410;
  w.tumble.tear.severed = 1.4;
  assert.deepEqual(
    draw(1.41, hit).map((p) => p.texture.label),
    ['splat'],
  );
});

void test('the lip catches a jaw, a pulsing heart, a brain or a dangling eye and yields the last beat to the boot', (t) => {
  const { draw, lens } = stage(t);
  const bite = (at: number) => draw(at, impact({}, 0));
  const open = part(bite(0.21), 'lowerPlate').y;
  assert.ok(open > part(bite(0.43), 'lowerPlate').y + 20);
  assert.ok(part(bite(0.61), 'tooth').rotation > 0);
  assert.ok(part(draw(0.21, impact({}, 4)), 'sausage').x > 310);
  const launch = impact({ rig: true, slide: 34 }, 4);
  const surf = (at: number) => part(draw(at, launch), 'upperPlate').x;
  assert.ok(surf(0.21) > launch.x + 140, 'clear of the jump flag');
  assert.ok(surf(0.21) < surf(0.45));
  assert.equal(surf(0.55), surf(0.72));
  assert.ok(part(draw(0.28, impact({}, 7)), 'eyeball').y > 20);
  const heart = impact({}, 1),
    mind = impact({}, 2),
    eye = impact({}, 3);
  const early = draw(0.24, heart);
  assert.equal(early.filter((p) => p.texture.label === 'fist').length, 2);
  assert.ok(part(draw(0.5, heart), 'thumbsup').y > 0);
  assert.ok(part(draw(0.46, mind), 'brain').y > 0);
  const rapid = [0.1, 0.2, 0.3].map((at) => ({ ...mind, at }));
  lens.budget.density = 0.35;
  assert.ok(part(draw(0.46, heart, ...rapid), 'heart').y > 0);
  lens.budget.density = 1;
  const neck = draw(0.32, eye);
  assert.ok(part(neck, 'bloodshot').y > part(neck, 'tongueBed').y);
  assert.ok(!draw(0.88, eye).some((p) => p.texture.label === 'tongueBed'));
  assert.ok(
    !draw(0.28, impact({ boot: true })).some(
      (p) => p.texture.label === 'heart',
    ),
  );
  lens.captionInset = 135;
  assert.ok(!draw(0.27, heart).some((p) => p.texture.label === 'heart'));
});

void test('replaying an 80-cue heap in reverse reuses the pool, with less ink at phone density and still puddles under reduced motion', (t) => {
  const { draw, lens, road } = stage(t);
  const heap = Array.from({ length: 80 }, (_, i) => ({
    ...impact({ grade: 3, slide: i % 2 ? -16 : 18 }, i),
    at: i * 0.025,
    x: (i % 6) * 113 + 54,
  }));
  const original = structuredClone(heap);
  const cut = (at: number) => draw(at, ...heap);
  const saved = cut(2.14);
  const frame = photo(saved);
  assert.ok(frame.length > 9 && frame.length <= 42);
  const keys = new Set(saved);
  assert.deepEqual(cut(11), []);
  assert.deepEqual(photo(cut(2.14)), frame);
  assert.ok(actors(road).every((p) => keys.has(p)));
  cut(0.24);
  lens.budget.density = 0.35;
  const few = cut(2.14);
  assert.ok(few.length < frame.length && few.length <= 20);
  lens.reduced = true;
  const still = cut(2.14);
  assert.ok(
    still.every((p) => ['skidmark', 'clot'].includes(p.texture.label ?? '')),
  );
  assert.ok(still.length <= 6);
  const single = impact({ grade: 3 });
  assert.deepEqual(photo(draw(0.11, single)), photo(draw(0.82, single)));
  lens.budget.density = 0;
  assert.equal(cut(2.14).length, 0);
  lens.reduced = false;
  lens.budget.density = 1;
  assert.deepEqual(photo(cut(2.14)), frame);
  assert.deepEqual(heap, original);
});
