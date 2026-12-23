import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type Container,
  FilterSystem,
  type GlProgram,
  Mesh,
  type Shader,
  Texture,
  UniformGroup,
} from 'pixi.js';
import { AbilityLens } from '../lib/game/effects/ability-lens';
import { CostumeSheen } from '../lib/game/effects/shaders/costume-sheen';
import { ponyPalette } from '../lib/game/effects/shaders/pony-palette';
import { Getaway } from '../lib/game/effects/escape/stage';
import { Deluge } from '../lib/game/effects/deluge/stage';
import { planet } from '../lib/game/effects/invasion/orbit';
import { sun } from '../lib/game/effects/projection/sun';
import { prepareMesh } from '../lib/game/effects/shaders/prepare-pipelines';
import { Tissue } from '../lib/game/effects/slapstick/tissue';
import { CombustionEffects } from '../lib/game/effects/combustion';
import { ImpactEffects } from '../lib/game/effects/impact-effects';
import { RocketExhaust } from '../lib/game/effects/rocket-exhaust';
import { Lights } from '../lib/game/effects/riot/lights';
import { FIRE_HASH } from '../lib/game/effects/shaders/fire-noise';
import { proceduralProgram } from '../lib/game/effects/shaders/procedural-program';
import { theatre } from './renderer-theatre';
import { installDriver, prints } from './support/webgl';

void test('WebGL2 links each Riot print once, including after a WebGL1 stage', async (t) => {
  installDriver();
  const lights = new Lights();
  t.after(() => lights.dispose());
  for (const webGLVersion of [2, 1, 2]) {
    const { renderer, generated } = await prints('aPosition', 'aUV');
    try {
      Object.assign(renderer.context, { webGLVersion });
      const links = new Map<WebGLProgram, number>();
      const inputs = new Set<number>();
      Object.assign(renderer.gl, {
        linkProgram(program: WebGLProgram) {
          links.set(program, (links.get(program) ?? 0) + 1);
        },
        getAttribLocation: (_: WebGLProgram, key: string) =>
          key === 'aPosition' ? 3 : 5,
        vertexAttribPointer(index: number) {
          inputs.add(index);
        },
      });
      lights.restoreGraphics();
      lights.prepare(renderer);
      lights.prepare(renderer);
      assert.equal(generated.length, 1);
      assert.equal(links.size, 14);
      assert.deepEqual(inputs, new Set(webGLVersion === 2 ? [3, 5] : [0, 1]));
      assert.deepEqual(
        new Set(links.values()),
        new Set([webGLVersion === 2 ? 1 : 2]),
      );
    } finally {
      renderer.destroy();
    }
  }
});

void test('weather uses the same native programs for the hidden and live stages', async (t) => {
  const { session, r, restore } = theatre(t);
  t.after(() => r.dispose());
  const weather = [
    'actor',
    'charge',
    'glass',
    'heat',
    'optics',
    'paper',
    'plasma',
    'rain',
    'reflections',
    'singer',
  ];
  const renderer = r.app.renderer;
  if (!('gl' in renderer)) assert.fail('Expected WebGL');
  const context = { webGLVersion: 2 };
  Object.assign(renderer.gl, { flush() {} });
  session.preparation = { world: 'farm', progress: 0, failed: false };
  session.preparing = new AbortController();
  const hidden = new Map<string, GlProgram>();
  const live = new Map<string, GlProgram>();
  function collect(shader: Shader, programs: Map<string, GlProgram>) {
    const key = weather.find((name) => Object.hasOwn(shader.resources, name));
    if (key) programs.set(key, shader.glProgram);
  }
  Object.assign(renderer, {
    context,
    render({ container }: { container: Container }) {
      for (const child of container.children)
        if (child instanceof Mesh && child.shader)
          collect(child.shader, hidden);
    },
  });
  t.mock.method(renderer.shader, 'bind', (shader: Shader) =>
    collect(shader, live),
  );
  await session.prepareRenderer();
  assert.equal(hidden.size, weather.length);
  const hash = proceduralProgram('', '', FIRE_HASH).fragment;
  for (const name of ['heat', 'rain', 'reflections'])
    assert.ok(hidden.get(name)?.fragment?.includes(hash), name);
  const prepare = () => r.prepareLevel('farm', 'buttercup');
  for (const version of [2, 1, 2]) {
    if (live.size) {
      live.clear();
      context.webGLVersion = version;
      restore();
    }
    await prepare();
    assert.equal(live.size, weather.length);
    for (const [name, program] of live) {
      const native = version === 2;
      assert.equal(program.vertex?.startsWith('#version 300 es'), native, name);
      assert.equal(
        program.fragment?.startsWith('#version 300 es'),
        native,
        name,
      );
      assert.equal(program === hidden.get(name), native, name);
    }
  }
});

void test('all copies share the prepared program through a context switch without extra probe draws', (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const renderer = r.app.renderer;
  const context = { webGLVersion: 2 };
  Object.assign(renderer, { context });
  const fire = new CombustionEffects();
  const jet = new RocketExhaust();
  const hit = new ImpactEffects(r.app.renderer, {
    'nuclear-cloud': Texture.WHITE,
  });
  t.after(() => {
    fire.dispose();
    jet.dispose();
    hit.dispose();
  });
  const rays = hit.backdrop.children.filter(
    (node) => node.label === 'impact-rays',
  );
  assert.equal(rays.length, 2);
  const portal = hit.container.getChildByLabel('ability-vortex');
  const glow = hit.nuclear.view.getChildByLabel('nuclear-heat-rays');
  const probes = t.mock.method(renderer, 'generateTexture');
  for (const version of [2, 1, 2]) {
    context.webGLVersion = version;
    const before = probes.mock.callCount();
    fire.prepare(renderer, true);
    jet.restoreGraphics(renderer);
    jet.prepare(renderer);
    assert.equal(probes.mock.callCount() - before, 2);
    if (before) hit.restoreGraphics(r.app.renderer);
    else hit.prepare(renderer, 'ghost');
    for (const [group, copies] of [
      ['combustion', fire.flames],
      ['flame', jet.flames],
      ['burst', rays],
      ['portal', [portal]],
      ['nuclear', [glow]],
    ] as const) {
      const programs = new Set<GlProgram>();
      const resources = new Set<unknown>();
      for (const mesh of copies) {
        if (!(mesh instanceof Mesh) || !mesh.shader)
          assert.fail('Missing effect');
        const shader: Shader = mesh.shader;
        programs.add(shader.glProgram);
        assert.ok(shader.resources[group] instanceof UniformGroup, group);
        resources.add(shader.resources[group]);
        const source = shader.glProgram.fragment ?? '';
        assert.equal(
          source.startsWith('#version 300 es'),
          version === 2,
          mesh.label,
        );
        if (group === 'burst') assert.match(source, /precision mediump float;/);
      }
      assert.equal(programs.size, 1);
      assert.equal(resources.size, copies.length);
    }
  }
});

void test('the warm stage switches the sun, planet, flesh and all three splashes with the display', (t) => {
  const { r } = theatre(t);
  const context = { webGLVersion: 2 };
  const renderer = r.app.renderer;
  Object.assign(renderer, { context });
  const sky = [sun(), planet(Texture.WHITE).view];
  const flesh = new Tissue().mount();
  const escape = new Getaway({});
  const deluge = new Deluge({});
  t.after(() => {
    for (const mesh of sky) {
      mesh.shader?.destroy();
      mesh.geometry.destroy(true);
      mesh.destroy();
    }
    flesh.destroy();
    escape.dispose();
    deluge.dispose();
    r.dispose();
  });
  const jars = [escape, deluge].flatMap((owner) =>
    owner.view.getChildrenByLabel('fresh-jam', true),
  );
  assert.equal(jars.length, 3);
  for (const version of [2, 1, 2]) {
    context.webGLVersion = version;
    prepareMesh(renderer, [...sky, flesh]);
    escape.prepare(renderer, true);
    deluge.prepare(renderer);
    const splashes = new Set<GlProgram>();
    for (const mesh of [...sky, flesh, ...jars]) {
      if (!(mesh instanceof Mesh) || !mesh.shader) assert.fail('No shader');
      const shader: Shader = mesh.shader;
      if (mesh.label === 'fresh-jam') splashes.add(shader.glProgram);
      assert.equal(
        shader.glProgram.vertex?.startsWith('#version 300 es'),
        version === 2,
        mesh.label,
      );
    }
    assert.equal(splashes.size, 1);
  }
});

void test('baked portraits, costumes and live filters select the current display without replacing bindings', (t) => {
  const { r } = theatre(t);
  const renderer = r.app.renderer;
  if (!('gl' in renderer)) assert.fail('Missing WebGL');
  const context = { webGLVersion: 2 };
  Object.assign(renderer, { context });
  const system = new FilterSystem(renderer);
  const apply = t.mock.method(system, 'applyFilter', () => {});
  const filters = [
    ponyPalette('midnight'),
    new CostumeSheen().filter,
    new AbilityLens().filter,
  ];
  t.after(() => {
    for (const fx of filters) fx.destroy();
    system.destroy();
    r.dispose();
  });
  for (const fx of filters) {
    const bindings = fx.resources;
    const initial = fx.glProgram;
    const palette = fx.resolution;
    for (const version of [2, 1, 2]) {
      context.webGLVersion = version;
      fx.apply(system, Texture.WHITE, Texture.EMPTY, true);
      assert.equal(
        fx.glProgram.vertex?.startsWith('#version 300 es'),
        version === 2,
      );
      assert.equal(fx.glProgram === initial, version === 1);
      assert.equal(fx.resources, bindings);
      assert.equal(fx.resolution, palette);
    }
  }
  assert.equal(apply.mock.callCount(), 9);
});
