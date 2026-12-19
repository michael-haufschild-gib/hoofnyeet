import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { GpuGraphicsContext, Texture, buildContextBatches } from 'pixi.js';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { CarnageBrush } from '../lib/game/effects/slapstick/carnage-brush';
import { carnageSpectators } from '../lib/game/effects/slapstick/carnage-landing-acts';
import { cartwheel } from '../lib/game/effects/slapstick/carnage-landing-props';
import { createGame } from '../lib/game/game-state';
import { body, pile } from './support/marker';

function painting(t: TestContext, scene = cartwheel, exhausted = false) {
  const brush = new CarnageBrush({
    bone: Texture.WHITE,
    eye: Texture.WHITE,
    cheese: Texture.WHITE,
    sheep: Texture.WHITE,
    goose: Texture.WHITE,
    straightLeg: Texture.WHITE,
  });
  t.after(() => {
    brush.dispose();
    brush.drawings.destroy();
    brush.actors.destroy({ children: true });
  });
  const s = createGame();
  const cue: CarnageCue = {
    id: 'keys',
    kind: 'landing',
    landing: 'cartwheel',
    world: 'farm',
    stage: 0,
    at: 0,
    x: 0,
    y: 0,
    power: 1,
    seed: 42,
  };
  const piano = body(47, 'piano', 560, -160);
  s.wreck = {
    ...pile(),
    bodies: [piano],
    carnage: {
      cues: [cue, { ...cue, id: 'lid', propId: piano.id, stage: 2 }],
      attachments: [],
    },
  };
  return (left: number, right: number, age: number, reduced = false) => {
    brush.clear();
    brush.rewind();
    brush.left = left;
    brush.right = right;
    brush.gentle = brush.reduced = reduced;
    if (exhausted)
      for (let i = 0; i < brush.pool.length; i++)
        brush.art('bone', left, 0, 16);
    const used = brush.visible;
    scene(brush, cue, age, s);
    brush.hideUnused();
    const actors = brush.pool
      .slice(used, brush.visible)
      .map(({ label, x, y, rotation }) => ({ label, x, y, rotation }));
    const strand = brush.tissue.renderable
      ? Array.from(brush.tissue.geometry.getBuffer('aPosition').data)
      : [];
    const gpu = new GpuGraphicsContext();
    try {
      buildContextBatches(brush.drawings.context, gpu);
      const { vertices, indices } = gpu.geometryData;
      const ink = gpu.batches.map((batch) => {
        const start = batch.indexOffset;
        const xy = indices
          .slice(start, start + batch.indexSize)
          .flatMap((i) => [vertices[i * 2]!, vertices[i * 2 + 1]!]);
        const x = xy.filter((_, i) => i % 2 === 0);
        return {
          color: batch.color,
          xy,
          min: Math.min(...x),
          max: Math.max(...x),
        };
      });
      return { actors, ink, strand };
    } finally {
      gpu.destroy();
    }
  };
}

void test('hidden keys and base skip all ink while the falling lid follows its own recorded body', (t) => {
  const paint = painting(t);
  assert.equal(paint(150, 400, 1).ink.length, 0);
  assert.equal(paint(-400, -115, 1).ink.length, 0);
  const lid = paint(519, 600, 1);
  assert.ok(lid.ink.some((p) => p.min <= 519));
  assert.ok(lid.ink.every((p) => p.min > 510));
  assert.equal(paint(519, 600, 3.8).ink.length, 0);
  assert.deepEqual(paint(519, 600, 1), lid);
  // The last bone's sprite still fits its pool margin past the shadow.
  const edge = paint(114, 400, 1);
  assert.equal(edge.ink.length, 0);
  assert.ok(edge.actors.some((p) => p.label === 'carnage-bone' && p.x === 78));
});

void test('offstage sheep and geese skip all face ink but return at the same pose on rewind', (t) => {
  const paint = painting(t, carnageSpectators);
  const full = paint(-300, 300, 4);
  const middle = paint(-60, 60, 4);
  assert.deepEqual(
    middle.actors.map((p) => p.x),
    [-5],
  );
  assert.equal(middle.ink.length, 0);
  assert.equal(middle.strand.length, 0);
  assert.equal(paint(-520, -250, 4).ink.length, 0);
  assert.equal(paint(230, 530, 4).ink.length, 0);
  assert.deepEqual(paint(-300, 300, 4), full);
});

void test('the outer mouth, eyes, bone and longest spit strand survive the padded edge or a full sprite pool', (t) => {
  const paint = painting(t, carnageSpectators);
  const packed = painting(t, carnageSpectators, true);
  // At this age the strand reaches 46 units beyond the sheep plus the rim.
  const age = 0.7 + (17 * Math.PI) / 16;
  for (const reduced of [false, true]) {
    const full = paint(-300, 300, age, reduced);
    const sheep = paint(-124, -120, age, reduced);
    assert.ok(full.strand.length > 0);
    assert.deepEqual(sheep.strand, full.strand);
    assert.deepEqual(
      sheep.ink,
      full.ink.filter((p) => p.max < 0),
    );
    const goose = paint(108, 109, age, reduced);
    assert.ok(goose.actors.some((p) => p.x === 145));
    assert.deepEqual(
      goose.ink,
      full.ink.filter((p) => p.min > 0),
    );
    const crowded = packed(-300, 300, age, reduced);
    assert.equal(crowded.actors.length, 0);
    assert.deepEqual(crowded.ink, full.ink);
    assert.deepEqual(crowded.strand, full.strand);
  }
});

void test('piano edges retain every crossing triangle and sprite through strikes, pauses and reverse seeks', (t) => {
  const paint = painting(t);
  for (const age of [0, 2.3, 4.2, 4.6, 5, 1.4]) {
    const reduced = age === 2.3 || age === 4.6;
    const full = paint(-500, 800, age, reduced);
    for (const [left, right] of [
      [112, 400],
      [-400, -98],
      [-76, -10],
      [44, 78],
      [220, 440],
      [601, 700],
      [400, 519],
      [-54, -38],
      [44, 78],
    ] as const) {
      const cropped = paint(left, right, age, reduced);
      const visible = (p: { min: number; max: number }) =>
        p.max >= left && p.min <= right;
      assert.deepEqual(cropped.ink.filter(visible), full.ink.filter(visible));
      const inside = (p: { x: number }) => p.x >= left && p.x <= right;
      assert.deepEqual(
        cropped.actors.filter(inside),
        full.actors.filter(inside),
      );
      assert.ok(cropped.ink.length < full.ink.length);
    }
    assert.deepEqual(paint(-500, 800, age, reduced), full);
  }
});
