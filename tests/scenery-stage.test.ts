import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { withMediumPrecision } from './support/medium-precision';
import {
  Container,
  type MeshGeometry,
  Rectangle,
  Sprite,
  Texture,
  TextureSource,
  WebGPURenderer,
} from 'pixi.js';
import { GROUND_Y } from '../lib/game/art/geometry';
import { SHOULDER } from '../lib/game/art/running-lane';
import { StageScenery } from '../lib/game/effects/scenery/stage';
import { createGame } from '../lib/game/game-state';

function theatre(t: TestContext) {
  const paper = new Sprite();
  const r = {
    w: 800,
    h: 430,
    zoom: 1,
    world: { x: -2180, y: 350 },
    budget: { density: 1, resolution: 1 },
    background: new Container(),
    sideshow: new Container(),
    bgSprites: [paper] as const,
    reduced: false,
  };
  const art = new Texture({
    source: new TextureSource({ width: 1536, height: 1024 }),
  });
  const stage = withMediumPrecision(() => new StageScenery(r, art));
  t.after(() => {
    if (!stage.view.destroyed) stage.dispose();
    r.background.destroy({ children: true });
    art.destroy(true);
  });
  paper.position.set(-133, -300);
  paper.width = 1200;
  paper.height = 800;
  const s = createGame();
  s.phase = 'landing';
  s.impactX = 2500;
  s.impactSpeed = 1055;
  s.phaseTime = 0.28;
  s.sceneTime = 40.5;
  function vector(name: string): Float32Array {
    const group = stage.view.shader?.resources.paper;
    const value = group?.uniforms[name];
    if (!(value instanceof Float32Array))
      assert.fail('Missing uniform ' + name);
    return value;
  }
  return { r, s, paper, stage, art, vector };
}

function layout(grid: MeshGeometry) {
  return Object.entries(grid.attributes).map(
    ([name, { format, stride, offset }]) => [name, format, stride, offset],
  );
}

void test('GPU fallback keeps the backdrop through storms and impact', (t) => {
  const { stage, s, paper } = theatre(t);
  stage.prepare(new WebGPURenderer());
  stage.draw(s, 1);
  assert.ok(paper.visible && !stage.view.visible);
});

void test('the hidden six-pixel print warms the live shader and vertex layout with one quad', (t) => {
  const { stage, art } = theatre(t);
  const background = new Container();
  const sample = StageScenery.sample(background, art);
  const view = sample.view;
  const grid = view.geometry;
  const buffers = grid.buffers.slice();
  const live = stage.view;
  if (!view.shader || !live.shader) assert.fail('Missing paper shader');
  assert.equal(view.shader.glProgram, live.shader.glProgram);
  assert.equal(view.batched, false);
  assert.equal(view.visible, true);
  assert.deepEqual([view.width, view.height], [6, 6]);
  assert.deepEqual(layout(grid), layout(live.geometry));
  assert.equal(grid.topology, live.geometry.topology);
  const indices = grid.indexBuffer;
  assert.ok(indices.data instanceof Uint16Array);
  assert.deepEqual([grid.getSize(), indices.data.length], [4, 6]);
  assert.equal(indices.descriptor.size, indices.data.byteLength);
  assert.deepEqual(grid.positions, grid.uvs);
  sample.dispose();
  background.destroy({ children: true });
  assert.equal(view.destroyed, true);
  for (const buffer of buffers) assert.equal(buffer.destroyed, true);
  assert.equal(art.source.destroyed, false);
  assert.equal(live.geometry.getSize(), 49 * 37);
});

void test('an active flat replaces the sprite without touching the foreground and releases only its own GPU buffers', (t) => {
  const { r, s, paper, stage, art } = theatre(t);
  const prop = r.sideshow;
  const view = stage.view;
  const grid = view.geometry;
  const triangles = grid.indexBuffer;
  const positions = grid.getBuffer('aPosition');
  stage.draw(s);
  assert.deepEqual(
    r.background.children.map((layer) => layer.uid),
    [view.uid, paper.uid, prop.uid],
  );
  assert.equal(view.visible, true);
  assert.equal(paper.visible, false);
  assert.equal(view.texture, art);
  assert.ok(triangles.data instanceof Uint16Array);
  assert.equal(triangles.data.byteLength, triangles.descriptor.size);
  assert.equal(Math.max(...triangles.data), positions.data.length / 2 - 1);
  assert.ok(positions.data.length / 2 <= 2048);
  assert.ok(triangles.data.length / 3 <= 3600);
  const fragment = view.shader?.glProgram.fragment ?? '';
  assert.match(fragment, /precision mediump float;/);
  assert.doesNotMatch(
    fragment,
    /\b(?:highp|dFdx|dFdy|fwidth|pow|textureGrad)\b/,
  );
  stage.dispose();
  assert.equal(positions.destroyed, true);
  assert.equal(triangles.destroyed, true);
  assert.equal(art.source.destroyed, false);
  assert.deepEqual(
    r.background.children.map((layer) => layer.uid),
    [paper.uid, prop.uid],
  );
  assert.equal(paper.visible, true);
});

void test('camera pans and odd aspect ratios preserve exact painted UVs, including one-texel pages and cropped bottom edges', (t) => {
  const { r, s, paper, stage, art, vector } = theatre(t);
  stage.draw(s);
  const sheet = vector('uSheet');
  const plane = vector('uPlane');
  const grid = stage.view.geometry;
  const print = vector('uInk');
  assert.equal(print[0], 1, 'medium precision GPUs must use the one-tap path');
  for (const [w, h] of [
    [844, 294],
    [320, 480],
    [390, 732],
    [1920, 970],
  ] as const) {
    r.w = w;
    r.h = h;
    paper.width = w * 1.42;
    paper.height = h * 1.25;
    for (const pan of [0, 0.14, 0.42]) {
      paper.position.set(-w * pan, -h * pan);
      stage.draw(s);
      const visible = Math.min(h, paper.height + paper.y);
      assert.equal(stage.view.scale.x, w);
      assert.ok(Math.abs(stage.view.scale.y - visible) < 0.001);
      assert.deepEqual(
        sheet,
        new Float32Array([
          -paper.x / paper.width,
          -paper.y / paper.height,
          w / paper.width,
          visible / paper.height,
        ]),
      );
      assert.equal(vector('uPlane'), plane);
      assert.equal(vector('uSheet'), sheet);
      assert.equal(vector('uInk'), print);
      assert.equal(stage.view.geometry, grid);
    }
  }
  paper.y = -paper.height;
  stage.draw(s, 1);
  assert.equal(
    stage.view.visible,
    false,
    'fully clipped sheets have no sampleable height',
  );
  paper.y = -90;
  const dot = new Texture({
    source: new TextureSource({ width: 1, height: 1 }),
  });
  paper.texture = dot;
  stage.draw(s);
  assert.equal(stage.view.shader?.resources.uTexture, dot.source);
  assert.deepEqual(plane.slice(2), new Float32Array([0.5, 0.5]));
  assert.ok([...sheet, ...plane, ...print].every(Number.isFinite));
  const region = new Texture({
    source: art.source,
    frame: new Rectangle(0, 0, 120, 80),
  });
  paper.texture = region;
  stage.draw(s);
  assert.equal(
    stage.view.visible,
    false,
    'a future atlas must never sample its neighbours',
  );
  stage.dispose();
  region.destroy();
  dot.destroy(true);
});

void test('the flat print stops just behind the shaken lane without changing camera or texel spacing', (t) => {
  const { r, s, paper, stage, art } = theatre(t);
  s.phase = 'runup';
  const draw = () => {
    stage.draw(s);
    const crop = paper.texture;
    const edge = paper.y + paper.visualBounds.maxY * paper.scale.y;
    const lane = r.world.y + (GROUND_Y - SHOULDER) * r.zoom;
    assert.ok(
      edge >= lane + 2 && edge < lane + 2 + paper.scale.y,
      'one source row of slack behind the two pixel bleed',
    );
    assert.equal(crop.source, art.source);
    assert.deepEqual([paper.width, paper.height], [1200, 800]);
    assert.equal(crop.uvs.y2, paper.visualBounds.maxY / art.height);
    assert.equal(crop.uvs.x2, 1);
    return crop;
  };
  const first = draw();
  const start = first.frame.height;
  for (const [zoom, shake, density, reduced] of [
    [0.27, 7, 0.35, false],
    [1.82, -7, 1, true],
    [1, 0, 1, false],
  ] as const) {
    r.world.y = 350 + shake;
    r.zoom = zoom;
    r.reduced = reduced;
    r.budget.density = density;
    assert.equal(draw(), first);
  }
  assert.equal(first.frame.height, start, 'same crop after a seek');
  r.world.y = 900;
  stage.draw(s);
  assert.equal(paper.texture.uvs.y2, 1);
  assert.equal(paper.visualBounds.maxY, 1024);
  r.world.y = 350;
  assert.equal(draw(), first);
  stage.dispose();
  assert.equal(paper.texture, art);
  assert.equal(first.destroyed, true);
  assert.equal(art.source.destroyed, false);
  assert.equal(art.frame.height, 1024);
});

void test('folds keep their original grid and sampling through the first row behind the road', (t) => {
  const { r, s, stage, art, vector } = theatre(t);
  const view = stage.view;
  const mesh = view.geometry;
  const positions = mesh.positions.slice();
  const rows = positions.filter((_, index) => index % 2 === 1);
  stage.draw(s, 1);
  const sheet = vector('uSheet').slice();
  const plane = vector('uPlane').slice();
  for (const y of [350, 802, 179.83, 350]) {
    r.world.y = y;
    stage.draw(s, 1);
    const lane = y + (GROUND_Y - SHOULDER) * r.zoom;
    const hidden = rows.find((row) => row * r.h >= lane + 2);
    assert.equal(vector('uCloud')[2], hidden ?? 1);
    assert.equal(view.scale.y, r.h);
    assert.deepEqual(vector('uSheet'), sheet);
    assert.deepEqual(vector('uPlane'), plane);
    assert.deepEqual(mesh.positions, positions);
    assert.equal(view.texture, art);
  }
});

void test('reduced movement and the lowest budget preserve a storm tint without running the effect or retaining stale ink', (t) => {
  const { r, s, paper, stage, vector } = theatre(t);
  s.phase = 'runup';
  stage.draw(s);
  assert.equal(stage.view.visible, false);
  assert.equal(paper.tint, 0xffffff);
  stage.draw(s, 1);
  const sky = vector('uCloud').slice();
  s.time = 1000;
  stage.draw(s, 1);
  assert.deepEqual(vector('uCloud'), sky);
  s.sceneTime = 41.5;
  stage.draw(s, 1);
  assert.notDeepEqual(vector('uCloud'), sky);
  for (const [reduced, density] of [
    [true, 1],
    [false, 0.35],
  ] as const) {
    r.reduced = reduced;
    r.budget.density = density;
    stage.draw(s, 1);
    assert.equal(stage.view.visible, false);
    assert.equal(paper.visible, true);
    assert.ok(paper.tint >> 16 < (paper.tint & 255));
    stage.draw(s, 0);
    assert.equal(paper.tint, 0xffffff);
  }
  r.budget.density = 0.55;
  stage.draw(s, 0.8);
  assert.equal(stage.view.visible, true);
  assert.equal(
    vector('uInk')[0],
    0,
    'weather alone must not pay for the second texture tap',
  );
});

void test('the first painted pose exercises the storm shader on the actual stage, once per context', (t) => {
  const { r, paper, stage, s, vector } = theatre(t);
  s.phase = 'countdown';
  let binds = 0;
  const renderer = {
    gl: {},
    shader: {
      bind(shader: unknown) {
        assert.equal(shader, stage.view.shader);
        binds++;
      },
    },
  } as unknown as import('pixi.js').Renderer;
  for (let round = 1; round <= 2; round++) {
    stage.prepare(renderer);
    stage.prepare(renderer);
    assert.equal(binds, round);
    assert.equal(stage.view.visible, false);
    assert.equal(paper.visible, true);
    stage.draw(s);
    assert.equal(stage.view.visible, true);
    assert.equal(
      paper.visible,
      true,
      'the first flat frame still uses the original sprite sampling',
    );
    assert.equal(
      r.background.children[0]?.uid,
      stage.view.uid,
      'the warm mesh precedes the paper sprite, as it does when the first squall arrives',
    );
    assert.ok(stage.view.alpha > 0 && stage.view.alpha < 1 / 255);
    assert.equal(stage.view.geometry.getSize(), 49 * 37);
    assert.equal(stage.view.geometry.indices.length, 48 * 36 * 6);
    assert.ok(stage.view.width <= 8 && stage.view.height <= 8);
    assert.equal(vector('uInk')[0], 0);
    assert.equal(vector('uCloud')[1], 0);
    assert.equal(vector('uCloud')[2], 1, 'all six warmup pixels');
    stage.draw(s);
    assert.equal(stage.view.visible, false);
    assert.equal(paper.visible, true);
    stage.draw(s, 1);
    assert.equal(stage.view.alpha, 1);
    assert.equal(paper.visible, false);
    stage.draw(s);
    stage.restoreGraphics();
  }
});
