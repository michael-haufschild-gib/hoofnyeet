import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh } from 'pixi.js';
import { withMediumPrecision } from './support/medium-precision';
import { CombustionEffects } from '../lib/game/effects/combustion';
import { comicBurst } from '../lib/game/effects/comic-burst';
import { AbilityLens } from '../lib/game/effects/ability-lens';
import { NuclearEffects } from '../lib/game/effects/nuclear';
import { RocketExhaust } from '../lib/game/effects/rocket-exhaust';
import { CostumeSheen } from '../lib/game/effects/shaders/costume-sheen';
import { ponyPalette } from '../lib/game/effects/shaders/pony-palette';
import { portalVortex } from '../lib/game/effects/shaders/portal-vortex';
import { WorldAtmosphere } from '../lib/game/effects/shaders/world-atmosphere';

// Exercise Pixi's real shader preprocessing, including its cached precision
// probe, in this test file's isolated Node process.
function captureEffects() {
  return withMediumPrecision(() => {
    const weather = new WorldAtmosphere();
    const combustion = new CombustionEffects();
    const exhaust = new RocketExhaust();
    const nuclear = new NuclearEffects({});
    const lens = new AbilityLens();
    const costume = new CostumeSheen();
    const portal = portalVortex();
    const burst = comicBurst();
    const palette = ponyPalette('midnight');
    try {
      const glow = nuclear.view.getChildByLabel('nuclear-heat-rays');
      const cloud = nuclear.view.getChildByLabel('nuclear-mushroom-cloud');
      assert.ok(glow instanceof Mesh && cloud instanceof Mesh);
      const fire = combustion.flames[0];
      const rocket = exhaust.flames[0];
      assert.ok(fire instanceof Mesh && rocket instanceof Mesh);
      const shaders = {
        weather: weather.view.shader!,
        combustion: fire.shader!,
        exhaust: rocket.shader!,
        glow: glow.shader!,
        lens: lens.filter,
        costume: costume.filter,
        portal,
        burst,
        palette,
      };
      return {
        fragments: Object.entries(shaders).map(([name, shader]) => ({
          name,
          source: shader.glProgram.fragment!,
        })),
        quad: weather.view.geometry.indexBuffer.data,
        cloud: cloud.geometry.indexBuffer.data,
      };
    } finally {
      weather.dispose();
      combustion.dispose();
      exhaust.dispose();
      nuclear.dispose();
      lens.dispose();
      costume.dispose();
      portal.destroy();
      burst.destroy();
      palette.destroy();
    }
  });
}

const effects = captureEffects();

void test('all fragment programs respect WebGL1 devices with only medium precision', () => {
  const invalid = effects.fragments.filter(({ source }) => {
    const declarations = source.match(/precision\s+\w+\s+float\s*;/g);
    return declarations?.join() !== 'precision mediump float;';
  });
  assert.deepEqual(
    invalid.map(({ name }) => name),
    [],
  );
});

void test('impact rings and spark bands never pass signed distances to GLSL pow', () => {
  const invalid = effects.fragments.filter(({ source }) =>
    /exp\(\s*-\s*pow\(/.test(source),
  );
  assert.deepEqual(
    invalid.map(({ name }) => name),
    [],
  );
});

void test('authored effect meshes fit WebGL1 unsigned short triangle indices', () => {
  const { quad, cloud } = effects;
  assert.deepEqual(quad, new Uint16Array([0, 1, 2, 0, 2, 3]));
  assert.ok(cloud instanceof Uint16Array);
  assert.equal(cloud.length, 8 * 9 * 6);
  assert.equal(Math.max(...cloud), 89);
  assert.deepEqual(cloud.slice(-6), new Uint16Array([79, 80, 88, 80, 89, 88]));
});
