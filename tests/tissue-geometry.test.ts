import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Graphics,
  GraphicsPath,
  Polygon,
  GpuGraphicsContext,
  buildContextBatches,
  type Geometry,
  type Mesh,
  type Shader,
} from 'pixi.js';
import { withMediumPrecision } from './support/medium-precision';
import { RenderBudget } from '../lib/game/art/render-budget';
import { Tissue } from '../lib/game/effects/slapstick/tissue';
import { CarnageBrush, INK } from '../lib/game/effects/slapstick/carnage-brush';

function original(g: Graphics) {
  const gpu = new GpuGraphicsContext();
  try {
    buildContextBatches(g.context, gpu);
    const { vertices, indices } = gpu.geometryData;
    const stream = [];
    for (const batch of gpu.batches) {
      const end = batch.indexOffset + batch.indexSize;
      for (let j = batch.indexOffset; j < end; j++) {
        const p = 2 * indices[j]!;
        stream.push(
          Math.fround(vertices[p]!),
          Math.fround(vertices[p + 1]!),
          batch.color >>> 0,
        );
      }
    }
    return { stream, count: vertices.length / 2 };
  } finally {
    gpu.destroy();
  }
}

function uploaded(view: Graphics | Mesh<Geometry, Shader>) {
  if (view instanceof Graphics) return original(view);
  const geometry = view.geometry;
  const xy = geometry.getBuffer('aPosition').data;
  const ink = new Uint32Array(xy.buffer, xy.byteOffset, xy.length);
  const stream = [];
  for (const i of geometry.indexBuffer.data)
    stream.push(xy[i * 3], xy[i * 3 + 1], ink[i * 3 + 2]);
  return { stream, count: xy.length / 3 };
}

void test('round ribbon caps share vertices without changing a triangle or its paint order', (t) => {
  const brush = new CarnageBrush({});
  const reference = new Graphics();
  t.after(() => {
    brush.dispose();
    brush.actors.destroy({ children: true });
    brush.drawings.destroy();
    reference.destroy();
  });
  brush.reduced = true;
  for (const unit of [1, 4, 2, 1]) {
    brush.clear();
    brush.tissue.scale.set(unit);
    brush.gentle = unit === 4;
    reference.clear();
    reference.scale.set(unit);
    reference.context.scale(1 / unit);
    for (const y of [-140, -121]) {
      brush.ribbon(100, y, 300, -75, 0, 8, brush.red, 24);
      for (const [color, width, alpha] of [
        [INK, 12, 1],
        [brush.red, 8, 1],
        [brush.pink, 2, 0.8],
      ] as const) {
        reference
          .moveTo(100, y)
          .bezierCurveTo(150, y + 24, 260, -51, 300, -75, 1 - 0.5 / unit)
          .stroke({
            color,
            width: width / unit,
            cap: 'round',
            join: 'round',
            alpha,
          });
      }
    }
    brush.hideUnused();
    const expected = original(reference);
    const actual = uploaded(brush.tissue);
    assert.deepEqual(actual.stream, expected.stream);
    assert.ok(
      actual.count < (expected.count * 2) / 3,
      actual.count + ' vertices for ' + expected.count + ' original vertices',
    );
  }
});

void test('rescaling a near-vertical or tiny strand keeps every world-space Bezier sample', (t) => {
  const g = new Tissue();
  const reference = new Graphics();
  t.after(() => {
    g.destroy();
    reference.destroy();
  });
  // The first span straddles Pixi's absolute collinearity epsilon. Scaling
  // its controls before subdivision can move the crest by six world units.
  const curves: Parameters<Tissue['curve']>[] = [
    [0, 0, 2.5e-8, 36, 8e-8, 35, 1e-7, 0],
    [5, -10, 5, 26, 5, 15, 5, -9],
    [10, -2, 10, -1, 10, -1, 10, -2],
    [0, 0, 0.001, -0.001, 0.001, 0.003, 0.002, 0.001],
    [8923, -80, 8813, -67, 8571, -1, 8483, -42],
  ];
  for (const curve of curves) {
    const [x, y, ax, ay, bx, by, xx, yy] = curve;
    const path = new GraphicsPath().moveTo(x, y);
    path.bezierCurveTo(ax, ay, bx, by, xx, yy, 0.5);
    const shape = path.shapePath.shapePrimitives[0]?.shape;
    if (!(shape instanceof Polygon)) assert.fail('Missing world-space path');
    const p = shape.points;
    for (const unit of [1, 4, 2, 4, 1]) {
      g.clear();
      g.scale.set(unit);
      g.curve(...curve);
      reference.clear();
      for (const [color, width, alpha] of [
        [0, 10, 1],
        [0xff8c44, 1.5, 0.8],
      ] as const) {
        g.stroke(color, width, alpha);
        reference.moveTo(p[0]! / unit, p[1]! / unit);
        for (let i = 2; i < p.length; i += 2)
          reference.lineTo(p[i]! / unit, p[i + 1]! / unit);
        reference.stroke({
          color,
          width: width / unit,
          cap: 'round',
          join: 'round',
          alpha,
        });
      }
      g.finish();
      const actual = uploaded(g);
      assert.ok(actual.stream.every(Number.isFinite));
      assert.deepEqual(actual.stream, original(reference).stream);
    }
  }
});

void test('a fully folded stroke or collapsed axle sends no invalid triangles', (t) => {
  const g = new Tissue();
  t.after(() => g.destroy());
  for (const unit of [1, 2, 4]) {
    g.clear();
    g.scale.set(unit);
    g.curve(8, -2, 8, -2, 8, -2, 8, -2);
    g.stroke(INK, 7);
    g.bar(8, 0, 8, 0);
    g.stroke(INK, 9, 1, 'butt');
    g.finish();
    assert.equal(g.renderable, false);
    assert.equal(g.bounds.isValid, false);
  }
});

void test('short and slanted pedal caps stay within 0.05 device pixels at maximum resolution', (t) => {
  const g = new Tissue();
  const resolution = new RenderBudget(4).maximumResolution;
  t.after(() => g.destroy());
  for (const [unit, zoom] of [
    [4, 1.125],
    [2, 2.25],
    [1, 2.8],
  ] as const) {
    for (const width of [1.5, 3, 6, 11, 17, 19]) {
      g.clear();
      g.scale.set(unit);
      g.bar(0, 0, 0.003, -0.004);
      g.stroke(INK, width);
      g.finish();
      const { stream } = uploaded(g);
      let spokes = 0;
      for (let i = 0; i < stream.length; i += 9) {
        // A cap triangle has a rim point, the endpoint and another rim point.
        if (stream[i + 3] !== 0 || stream[i + 4] !== 0) continue;
        const x = stream[i]! + stream[i + 6]!;
        const y = stream[i + 1]! + stream[i + 7]!;
        const chordRadius = (Math.hypot(x, y) * unit) / 2;
        assert.ok(Math.abs(width / 2 - chordRadius) * zoom * resolution < 0.05);
        spokes++;
      }
      assert.ok(spokes > 5);
    }
  }
});

void test('wagon shadow, flat axle and rounded pedals retain paint order across shorter seeks', (t) => {
  const g = new Tissue();
  const reference = new Graphics();
  const positions = g.geometry.getBuffer('aPosition');
  const indices = g.geometry.indexBuffer;
  t.after(() => {
    g.destroy();
    reference.destroy();
    assert.equal(positions.destroyed, true);
    assert.equal(indices.destroyed, true);
  });
  assert.equal(g.geometry.getBuffer('aColor'), positions);
  assert.equal(g.renderable, false);
  let storage: ArrayBufferLike | undefined;
  for (const [unit, spring] of [
    [1, 1],
    [4, 1],
    [2, 0.35],
    [4, 0],
    [1, 1],
  ] as const) {
    g.clear();
    g.scale.set(unit);
    reference.clear();
    reference.context.scale(1 / unit);
    const x = 226.625;
    g.shadow(x, 53 * spring, 301 * spring, 7, 0x501443, 0.24);
    reference
      .ellipse(x, 53 * spring, 301 * spring, 7)
      .fill({ color: 0x501443, alpha: 0.24 });
    const half = 233 * spring;
    g.bar(x - half, 8, x + half, 8);
    g.stroke(INK, 9, 1, 'butt');
    reference
      .moveTo(x - half, 8)
      .lineTo(x + half, 8)
      .stroke({ color: INK, width: 9 / unit });
    g.bar(x + 53, 0, x + 43, 38 * spring);
    for (const [color, width] of [
      [INK, 17],
      [0xffecbd, 11],
    ] as const) {
      g.stroke(color, width);
      reference
        .moveTo(x + 53, 0)
        .lineTo(x + 43, 38 * spring)
        .stroke({ color, width: width / unit, cap: 'round' });
    }
    g.finish();
    assert.equal(g.renderable, true);
    storage ??= positions.data.buffer;
    assert.equal(positions.data.buffer, storage);
    assert.deepEqual(uploaded(g).stream, original(reference).stream);
    assert.deepEqual(g.bounds.rectangle, reference.context.bounds.rectangle);
  }
  g.clear();
  g.finish();
  assert.equal(g.renderable, false);
  assert.equal(g.bounds.isValid, false);
});

void test('long tableaux widen indices without wrapping or discarding strokes', (t) => {
  const g = new Tissue();
  t.after(() => g.destroy());
  g.bar(0, 0, 25, 13);
  g.stroke(INK, 17);
  g.finish();
  const { geometry } = g;
  const vertices = geometry.getBuffer('aPosition').data.length / 3;
  const first = geometry.indexBuffer.data;
  assert.ok(first instanceof Uint16Array);
  const copies = Math.ceil(65536 / vertices) + 1;
  for (let i = 1; i < copies; i++) g.stroke(INK, 17);
  g.finish();
  const all = geometry.indexBuffer.data;
  assert.ok(all instanceof Uint32Array);
  assert.equal(all.length, first.length * copies);
  assert.deepEqual(
    all.slice(-first.length),
    Uint32Array.from(first, (index) => index + vertices * (copies - 1)),
  );
});

void test('the warmup triangle is invisible and the shader works with WebGL1 medium precision', (t) => {
  const g = withMediumPrecision(() => new Tissue().mount());
  const shader = g.shader;
  if (!shader) assert.fail('missing tissue shader');
  t.after(() => g.destroy());
  assert.equal(g.mount().shader, shader);
  assert.match(shader.glProgram.fragment ?? '', /precision mediump float;/);
  const initial = uploaded(g);
  assert.deepEqual(initial.stream, [0, 0, 0, 1, 0, 0, 0, 1, 0]);
});
