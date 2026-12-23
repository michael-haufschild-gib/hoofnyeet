import test from 'node:test';
import assert from 'node:assert/strict';
import { theatre } from './renderer-theatre';
import { createGame } from '../lib/game/game-state';
import { pile } from './support/marker';
import { SprayEffects } from '../lib/game/effects/spray-effects';
import { Tissue } from '../lib/game/effects/slapstick/tissue';
import { sprayPose } from '../lib/game/effects/motion/spray-motion';
import type { CarnageCue } from '../lib/game/catalogue/escalation';

const cue: CarnageCue = {
  id: 'contact',
  kind: 'impact',
  at: 0,
  x: 3000,
  y: -112,
  seed: 31,
  power: 1.8,
  world: 'afterlife',
};

void test('one texture and two draw groups keep every tooth, eye, stain and ghost independently posed', async (t) => {
  const { r, session } = theatre(t);
  await session.prepareRenderer();
  await r.prepareLevel('afterlife', 'buttercup');
  const s = new SprayEffects(r.textures);
  t.after(() => {
    s.dispose();
    r.dispose();
  });
  assert.equal(s.air.children.length, 2);
  assert.equal(s.ground.children.length, 0);
  const keys = ['bone', 'droplet', 'eye', 'ghost', 'tooth', 'cheese', 'splat'];
  const bone = r.textures.bone;
  if (!bone) assert.fail('Missing bone');
  for (const key of keys) {
    if (!r.textures[key]) assert.fail('Missing ' + key);
    assert.equal(r.textures[key].source, bone.source, key);
  }
  let traces = 0;
  const offscreen = {
    ...cue,
    x: 100,
    power: 0.7,
    get seed() {
      traces++;
      return cue.seed;
    },
  };
  s.begin(false, false, 1, 1850, 1920);
  s.cue(offscreen, 8);
  s.end();
  assert.equal(
    traces,
    0,
    'no seeded trajectories when the longest possible arc falls short',
  );
  // A visible cue keeps the same seeded flight between poses. Do not
  // retain its fan when only replay history is holding on to the source.
  const sample = (left: number) => {
    traces = 0;
    s.begin(false, false, 1, left, left + 400);
    s.cue(offscreen, 0.13);
    s.end();
    return traces;
  };
  const launch = sample(-100);
  assert.ok(sample(-100) < launch, 'no repeated trajectory rolls');
  assert.equal(sample(2000), 0);
  assert.equal(sample(-100), launch, 'rebuild a retired fan when seeking back');
  s.reset();
  assert.equal(sample(-100), launch, 'a new round does not hold old arcs');
  const age = 0.2;
  const spill = (gentle: boolean, many: boolean) => {
    s.begin(gentle, false, 1, 1000, 5000);
    s.cue(cue, age);
    if (many) {
      for (let i = 1; i < 20; i++) {
        s.cue({ ...cue, seed: i }, age);
        s.cue({ ...cue, seed: i }, 4);
      }
    }
    s.end();
  };
  spill(false, false);
  const air = s.falling.particleChildren;
  const ground = s.ground.particleChildren;
  assert.deepEqual(
    new Set(air.map((p) => p.texture.label)),
    new Set(['bone', 'droplet', 'eye', 'ghost', 'tooth']),
  );
  const first = air[0];
  const fromFan = sprayPose(cue, 0, age);
  if (!first || !fromFan) assert.fail('No first bone');
  assert.deepEqual(
    [first.x, first.y, first.rotation, first.anchorY],
    [fromFan.x, fromFan.y, fromFan.spin, 0.5],
  );
  const drop = air.find((p) => p.texture.label === 'droplet');
  const expected = sprayPose(cue, 1, age);
  if (!drop || !expected) assert.fail('No first droplet');
  assert.deepEqual(
    [drop.x, drop.y, drop.rotation, drop.anchorY, drop.scaleX],
    [
      expected.x,
      expected.y,
      expected.angle,
      0.77,
      (expected.radius * 2) / drop.texture.width,
    ],
  );
  spill(false, true);
  assert.deepEqual([air.length, ground.length], [256, 64]);
  assert.ok(ground.every((p) => p.texture.label === 'splat'));
  spill(true, true);
  assert.ok(
    air.length > 0 &&
      air.every(
        (p) => p.texture.label === 'ghost' || p.texture.label === 'cheese',
      ),
  );
  assert.equal(ground.length, 0);
  s.reset();
  assert.deepEqual([air.length, ground.length], [0, 0]);
  assert.ok(!s.falling.visible && !s.ground.visible);
  spill(false, false);
  assert.equal(air[0], first);
  assert.deepEqual(
    [first.x, first.y, first.rotation],
    [fromFan.x, fromFan.y, fromFan.spin],
  );
});

void test('offscreen smears skip tessellation but retain a stain crossing the view by its edge', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  await session.prepareRenderer();
  const s = createGame();
  s.wreck = { ...pile(), time: 1, carnage: { cues: [cue], attachments: [] } };
  const fx = r.carnageEffects;
  const ink = fx.behind.getChildByLabel('persistent-blood-smears');
  if (!ink) assert.fail('Missing smear layer');
  const paint = (x: number) => {
    fx.update(s, {
      w: 320,
      h: 510,
      zoom: 1,
      cameraX: x,
      world: { x: 160 - x, y: 400 },
      gentle: false,
      reduced: false,
      budget: { density: 1 },
    });
    return ink.getBounds();
  };
  // The five offsets of this seeded fan span x=2867..3123, a little
  // wider than the impact itself. The camera includes an 80-unit margin.
  assert.equal(paint(3390).width, 0);
  const rim = paint(3357);
  assert.ok(rim.minX > 3080 && rim.maxX > 3120);
  const full = paint(3000);
  assert.ok(full.minX < 2870 && full.maxX > 3120);
  assert.equal(paint(2610).width, 0);
});

void test('portrait, desktop and close shots share ribbon and wagon bounds across seeks', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  await session.prepareRenderer();
  const s = createGame();
  const fx = r.carnageEffects;
  const tissue = fx.behind.getChildByLabel('elastic-anatomy');
  if (!(tissue instanceof Tissue)) assert.fail('Missing ribbon layer');
  const paint = (zoom: number, focus?: number) => {
    const cues: CarnageCue[] =
      focus === undefined
        ? []
        : [{ ...cue, kind: 'landing', x: 100, stage: 0, carriage: 1 }];
    s.wreck = {
      ...pile(),
      focusX: focus ?? 100,
      time: 1,
      carnage: { cues, attachments: [{ from: 0, to: 12, elastic: true }] },
    };
    fx.update(s, {
      w: 320,
      h: 510,
      zoom,
      cameraX: 100,
      world: { x: 160 - 100 * zoom, y: 400 },
      gentle: false,
      reduced: false,
      budget: { density: 1 },
    });
    const box = tissue.getBounds();
    return {
      bounds: [box.minX, box.minY, box.maxX, box.maxY],
      triangles: tissue.geometry.indexBuffer.data.length / 3,
    };
  };
  // Free tissue, parked wagon, then a moving wagon with its lead taut.
  for (const focus of [undefined, 100, 270]) {
    const close = paint(2.8, focus);
    assert.equal(tissue.scale.x, 1);
    if (focus !== undefined) assert.ok(tissue.getBounds().width >= 600);
    const phone = paint(390 / 350, focus);
    assert.equal(tissue.scale.x, 4);
    assert.deepEqual(phone.bounds, close.bounds);
    const desktop = paint(1.65, focus);
    assert.equal(tissue.scale.x, 2);
    assert.deepEqual(desktop.bounds, close.bounds);
    assert.ok(phone.triangles < desktop.triangles);
    assert.ok(desktop.triangles < close.triangles);
    assert.deepEqual(paint(0.75, focus), phone);
    assert.deepEqual(paint(1.125, focus), phone);
    assert.deepEqual(paint(1.125001, focus), desktop);
    assert.deepEqual(paint(2.25, focus), desktop);
    assert.deepEqual(paint(2.250001, focus), close);
    assert.deepEqual(paint(390 / 350, focus), phone);
  }
});

void test('the violet spray uses one source and keeps the original tip, heel, highlights and ties at both speed changes', async (t) => {
  const { r, session } = theatre(t);
  await session.prepareRenderer();
  await r.prepareLevel('office', 'buttercup');
  const s = new SprayEffects(r.textures);
  t.after(() => {
    s.dispose();
    r.dispose();
  });
  const ink = s.ink;
  const live = ink.view.particleChildren;
  const radius = 7;
  const p = { x: -3, y: 2, alpha: 0.75 };
  const sources = new Set();
  const marks = new Set();
  const lengths: Record<string, number> = {
    'ink-syrup1': 0.7,
    'ink-syrup2': 1.24,
    'ink-syrup3': 1.85,
  };
  for (const stretch of [
    0.62, 0.75, 0.96999, 0.97001, 1.24, 1.54499, 1.54501, 1.9,
  ]) {
    s.begin(true, false, 1, -600, 600);
    ink.syrup(p.x, p.y, radius, stretch, 1.6, p.alpha);
    s.end();
    const d = live[0];
    if (!d) assert.fail('missing syrup');
    sources.add(d.texture.source);
    marks.add(d.texture.label);
    assert.deepEqual(
      [d.x, d.y, d.rotation, d.alpha, d.tint],
      [p.x, p.y, 1.6, p.alpha, 0xffffff],
    );
    const middle = d.texture.height - 17;
    const length = d.texture.label && lengths[d.texture.label];
    if (!length) assert.fail('unrecognised syrup frame');
    const top = middle - 14 * 2.5 * length;
    const bottom = middle + 14 * 0.9;
    const contact = d.anchorY * d.texture.height;
    assert.ok(
      Math.abs((contact - top) * d.scaleY - 2.5 * radius * stretch) < 1e-9,
    );
    assert.ok(Math.abs((bottom - contact) * d.scaleY - 0.9 * radius) < 1e-9);
  }
  assert.deepEqual(marks, new Set(Object.keys(lengths)));
  const first = live[0];
  s.begin(true, false, 1, -600, 600);
  ink.pool(14, 2, 30, 0.65);
  ink.material(p, 0.44, false, true);
  ink.material(p, 0.44, true, true);
  for (let n = 0; n < 400; n++) ink.tether(p, { x: 0, y: 6 }, true);
  s.end();
  assert.equal(live.length, 260);
  assert.ok(live.every((m) => m.texture.label !== 'ink-paper'));
  assert.deepEqual(
    live.slice(0, 4).map((m) => m.texture.label),
    ['ink-pool', 'ink-pool', 'ink-gentle', 'ink-straw'],
  );
  assert.deepEqual(
    live.slice(0, 2).map((m) => m.tint),
    [0xa579e6, 0xf1d5ff],
  );
  const line = live[4];
  if (!line) assert.fail('missing tether');
  assert.deepEqual(
    [
      line.x,
      line.y,
      line.tint,
      line.scaleX * line.texture.width,
      line.scaleY * line.texture.height,
    ],
    [-1.5, 4, 0x72f5e3, 5, 1.5],
  );
  for (const m of live) sources.add(m.texture.source);
  s.begin(false, false, 1, -600, 600);
  ink.material(p, 0.44, false, false);
  s.end();
  const memo = live[0];
  if (!memo) assert.fail('missing memo');
  assert.equal(memo, first);
  assert.equal(memo.tint, 0xffffff);
  assert.equal(memo.anchorY, 0.5);
  assert.equal(memo.texture.label, 'ink-paper');
  sources.add(memo.texture.source);
  assert.equal(sources.size, 1);
  s.reset();
  assert.equal(live.length, 0);
  assert.ok(!ink.view.visible);
});
