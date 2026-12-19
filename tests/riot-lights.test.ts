import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  GlProgram,
  Mesh,
  Rectangle,
  type GenerateTextureOptions,
  type MeshGeometry,
  type Shader,
} from 'pixi.js';
import { PRINTS } from '../lib/game/effects/riot/ink';
import { Lights } from '../lib/game/effects/riot/lights';
import { proceduralProgram } from '../lib/game/effects/shaders/procedural-program';
import { SCENE_MESH_VERTEX } from '../lib/game/effects/shaders/scene-mesh';
import { theatre } from './renderer-theatre';

function submission({ target, frame, resolution }: GenerateTextureOptions) {
  assert.deepEqual(frame, new Rectangle(-1, -1, 2, 2));
  assert.equal(resolution, 8);
  const children = target instanceof Mesh ? [target] : target.children;
  const draws = children.map((probe) => {
    assert.ok(probe instanceof Mesh && probe.shader && probe.isRenderable);
    const shader: Shader = probe.shader;
    const geometry: MeshGeometry = probe.geometry;
    return { probe, shader, geometry, key: shader.glProgram._key };
  });
  return { target, draws };
}

function rig(t: TestContext, interruptFirst = false) {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const lights = new Lights();
  t.after(() => lights.dispose());
  const renderer = r.app.renderer;
  const print = renderer.generateTexture.bind(renderer);
  const passes: ReturnType<typeof submission>[] = [];
  const targets: { destroyed: boolean }[] = [];
  t.mock.method(renderer, 'generateTexture', (opts: GenerateTextureOptions) => {
    passes.push(submission(opts));
    if (interruptFirst && passes.length === 1) throw Error('Interrupted draw');
    const texture = print(opts);
    targets.push(texture, texture.source);
    return texture;
  });
  function lastDraws(count: number) {
    assert.equal(passes.length, count);
    const pass = passes.at(-1);
    if (!pass) assert.fail('No Riot warmup submitted');
    assert.equal(pass.target.destroyed, true);
    assert.ok(pass.draws.every(({ probe }) => probe.destroyed));
    assert.ok(targets.every((target) => target.destroyed));
    return pass.draws;
  }
  const prepare = () => lights.prepare(renderer);
  return { lights, prepare, lastDraws };
}

void test('Riot warms every print in one 16px pass per context without changing the live stacking order', (t) => {
  const { lights, prepare, lastDraws } = rig(t);
  const keys = Object.values(PRINTS).map(
    (fragment) =>
      GlProgram.from(proceduralProgram(SCENE_MESH_VERTEX, fragment))._key,
  );
  assert.equal(new Set(keys).size, 14);
  const layers = [lights.back, lights.gloss, lights.front];
  for (let round = 1; round <= 2; round++) {
    if (round > 1) lights.restoreGraphics();
    prepare();
    prepare();
    const draws = lastDraws(round);
    assert.equal(draws.length, keys.length);
    assert.deepEqual(new Set(draws.map((d) => d.key)), new Set(keys));
    assert.deepEqual(
      layers.map((layer) =>
        layer.children.map((p) => p.label.replace('sketch-', '')),
      ),
      [
        [
          'fire',
          'orbit',
          'music',
          'vitals',
          'retina',
          'helix',
          'transit',
          'foam',
        ],
        ['plasma'],
        ['syrup', 'ligament', 'filament', 'marquee', 'sauce'],
      ],
    );
    for (const layer of layers) {
      for (const patch of layer.children) {
        assert.ok(patch instanceof Mesh && !patch.visible);
        assert.equal(patch.parent, layer);
        assert.ok(
          draws.some(
            (d) => d.shader === patch.shader && d.geometry === patch.geometry,
          ),
        );
      }
    }
  }
});

const exposure = {
  cue: {
    effect: 'fire',
    at: 0,
    duration: 1,
    x: 35,
    y: 51,
    seed: 76,
    size: 34,
    facing: -1,
    sockets: [],
  },
  age: 0.5,
  t: 0.5,
  alpha: 0.75,
  zoom: 1,
  front: { gentle: false },
} as const;

void test('an interrupted Riot pass frees its probes and retries with the same active lamp still on stage', (t) => {
  const { lights, prepare, lastDraws } = rig(t, true);
  lights.reset(1);
  const fire = lights.paint(exposure, 'fire', 35, 51, 34, 1, 0.7, 0.3);
  if (!fire?.shader) assert.fail('Missing live flame');
  const shader = fire.shader;
  const pose = () => [
    fire.x,
    fire.y,
    fire.scale.x,
    fire.scale.y,
    fire.alpha,
    fire.rotation,
    ...shader.resources.pigment.uniforms.uClock,
    ...shader.resources.pigment.uniforms.uPalette,
  ];
  const before = pose();
  assert.throws(prepare, /Interrupted draw/);
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (attempt === 2) {
      prepare();
      prepare();
    }
    const draws = lastDraws(attempt);
    assert.equal(draws.length, 14);
    assert.equal(fire.parent, lights.back);
    assert.ok(fire.visible && !fire.destroyed);
    assert.deepEqual(pose(), before);
    assert.equal(fire.shader, shader);
    assert.ok(
      draws.some((d) => d.shader === shader && d.geometry === fire.geometry),
    );
    assert.equal(lights.back.children.length, 8);
  }
  lights.reset(1);
  assert.equal(lights.paint(exposure, 'fire', 111, 222, 41), fire);
  assert.deepEqual([fire.x, fire.y], [111, 222]);
});

void test('overlapping lamps share one WebGL1 quad until disposal but keep independent clocks', (t) => {
  const { lights, prepare, lastDraws } = rig(t);
  prepare();
  lights.reset(2);
  const first = lights.paint(exposure, 'fire', 35, 51, 34);
  const second = lights.paint({ ...exposure, t: 0.25 }, 'fire', 13, 27, 28);
  assert.ok(first?.shader && second?.shader);
  assert.equal(first.shader.resources.pigment.uniforms.uClock[0], 0.5);
  assert.equal(second.shader.resources.pigment.uniforms.uClock[0], 0.25);
  const quad = first.geometry;
  const buffers = quad.buffers.slice();
  const draws = lastDraws(1);
  const shaders = draws.map((d) => d.shader);
  shaders.push(second.shader);
  let releases = 0;
  quad.on('destroy', () => releases++);
  try {
    assert.equal(second.geometry, quad);
    assert.ok(draws.every((d) => d.geometry === quad));
    assert.deepEqual(
      quad.positions,
      new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
    );
    assert.deepEqual(quad.uvs, new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]));
    assert.deepEqual(
      quad.indexBuffer.data,
      new Uint16Array([0, 1, 2, 0, 2, 3]),
    );
    assert.ok(buffers.every((b) => !b.destroyed));
  } finally {
    lights.dispose();
  }
  assert.equal(releases, 1);
  assert.ok(buffers.every((b) => b.destroyed));
  assert.ok(shaders.every((shader) => !shader.glProgram));
});
