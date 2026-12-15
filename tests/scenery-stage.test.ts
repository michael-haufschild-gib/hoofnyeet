import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Container,
  DOMAdapter,
  Rectangle,
  Sprite,
  Texture,
  TextureSource,
} from 'pixi.js';
import { StageScenery } from '../lib/game/effects/scenery/stage';
import { createGame } from '../lib/game/game-state';

function theatre() {
  const original = DOMAdapter.get();
  DOMAdapter.set({
    ...original,
    createCanvas: () => ({
      width: 1,
      height: 1,
      getContext: () => null,
      dispatchEvent: () => true,
    }),
  });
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
  const stage = new StageScenery(r, art);
  DOMAdapter.set(original);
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

void test('an active flat replaces the sprite without touching the foreground and releases only its own GPU buffers', () => {
  const { r, s, paper, stage, art } = theatre();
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
  r.background.destroy({ children: true });
  art.destroy(true);
});

void test('camera pans and odd aspect ratios preserve exact painted UVs, including one-texel pages and cropped bottom edges', () => {
  const { r, s, paper, stage, art, vector } = theatre();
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
  r.background.destroy({ children: true });
  region.destroy();
  dot.destroy(true);
  art.destroy(true);
});

void test('reduced movement and the lowest budget preserve a storm tint without running the effect or retaining stale ink', () => {
  const { r, s, paper, stage, art, vector } = theatre();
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
  stage.dispose();
  r.background.destroy({ children: true });
  art.destroy(true);
});

void test('the first painted pose exercises the storm shader on the actual stage, once per context', () => {
  const { r, paper, stage, art, s, vector } = theatre();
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
    assert.ok(stage.view.width <= 8 && stage.view.height <= 8);
    assert.equal(vector('uInk')[0], 0);
    assert.equal(vector('uCloud')[1], 0);
    stage.draw(s);
    assert.equal(stage.view.visible, false);
    assert.equal(paper.visible, true);
    stage.draw(s, 1);
    assert.equal(stage.view.alpha, 1);
    assert.equal(paper.visible, false);
    stage.draw(s);
    stage.restoreGraphics();
  }
  stage.dispose();
  art.destroy(true);
  paper.destroy();
});
