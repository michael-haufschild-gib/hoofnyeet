import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

declare global {
  interface Window {
    __mediumFragments: string[];
  }
}

test('WebGL1 links every effect without fragment highp and paints a repeatable pressure wave', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Keep WebGL1 and its real extensions. Simulate a device reporting no
    // fragment highp to Pixi's capability probe before any program is cached.
    const canvas = HTMLCanvasElement.prototype;
    const context = Reflect.get(canvas, 'getContext');
    Object.defineProperty(canvas, 'getContext', {
      configurable: true,
      value: function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl2') return null;
        return Reflect.apply(context, this, [type, ...rest]);
      },
    });
    const gl = WebGLRenderingContext.prototype;
    const precision = Reflect.get(gl, 'getShaderPrecisionFormat');
    gl.getShaderPrecisionFormat = function (stage, format) {
      if (stage === this.FRAGMENT_SHADER && format === this.HIGH_FLOAT)
        return { precision: 0, rangeMin: 0, rangeMax: 0 };
      return Reflect.apply(precision, this, [stage, format]);
    };

    // Inspect the driver's linked sources, including short-lived filters
    // used while baking pony and accessory textures.
    window.__mediumFragments = [];
    const link = Reflect.get(gl, 'linkProgram');
    gl.linkProgram = function (program) {
      Reflect.apply(link, this, [program]);
      if (!this.getProgramParameter(program, this.LINK_STATUS)) return;
      for (const shader of this.getAttachedShaders(program) ?? []) {
        const stage = this.getShaderParameter(shader, this.SHADER_TYPE);
        if (stage !== this.FRAGMENT_SHADER) continue;
        const source = this.getShaderSource(shader);
        if (!source) throw new Error('Missing linked fragment source');
        if (
          /precision mediump float;/.test(source) &&
          !/\bhighp\b/.test(source)
        )
          window.__mediumFragments.push(source);
      }
    };
  });
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    r.reduced = false;
    await r.prepareLevel('farm', 'midnight', undefined, 'dynamite', undefined, {
      opening: 'cinema',
      apex: 'shoal',
      finale: 'surgery',
    });
    await r.prepareLevel('candy', 'buttercup', undefined, 'spring', undefined, {
      opening: 'bubbles',
      apex: 'cannon',
      finale: 'carriage',
    });
    await r.prepareLevel(
      'office',
      'buttercup',
      undefined,
      'spring',
      undefined,
      {
        opening: 'solar',
        apex: 'rally',
        finale: 'billiards',
      },
    );
    await r.prepareLevel('moon', 'buttercup', undefined, 'spring', undefined, {
      opening: 'inspector',
      apex: 'witness',
      finale: 'opera',
    });
    await r.prepareLevel(
      'carnival',
      'buttercup',
      undefined,
      'spring',
      undefined,
      {
        opening: 'saucer',
        apex: 'vortex',
        finale: 'invasion',
      },
    );
    await r.prepareHat('disco');
    r.atmosphere.prepare(r.app.renderer, 'reef');
    r.atmosphere.prepare(r.app.renderer, 'glue');
    const path = '/lib/game/simulation.ts';
    const { createGame } = await import(path);
    const state = Object.assign(createGame(), {
      phase: 'flight',
      launched: true,
      x: 2500,
      y: -190,
      vx: 400,
      vy: -80,
      sceneTime: 1,
      time: 1,
    });
    r.reset();
    r.event({
      kind: 'crunch',
      sound: 'explosion',
      id: 'webgl1-impact',
      x: 2500,
      y: -190,
      time: 0.85,
      sceneTime: 0.85,
    });
    r.draw(state, 0, 1);
    const lens = r.impactEffects.lens.filter;
    const probe = document.createElement('canvas');
    probe.width = 160;
    probe.height = 90;
    const ctx = probe.getContext('2d');
    if (!ctx) throw new Error('Cannot read the pressure wave pixels');
    const shot = () => {
      r.app.render();
      ctx.drawImage(r.canvas, 0, 0, probe.width, probe.height);
      const pixels = ctx.getImageData(0, 0, probe.width, probe.height);
      return new Uint32Array(pixels.data.buffer);
    };

    // Only change the wave strength. Keep the filter running so a change
    // in antialiasing from toggling the framebuffer cannot pass the test.
    const slot = lens.resources.lens.uniforms.uWave0;
    if (!(slot instanceof Float32Array))
      throw new Error('Missing wave uniform');
    const strength = slot[3];
    if (strength === undefined || strength <= 0)
      throw new Error('Expected an active pressure wave in the first slot');
    const wave = shot();
    slot[3] = 0;
    const unchangedScene = shot();
    slot[3] = strength;
    const replay = shot();
    if (!('gl' in r.app.renderer)) throw new Error('Expected a WebGL renderer');
    const gl = r.app.renderer.gl;
    const programs = window.__mediumFragments;
    const missing = [
      ['uWorld'],
      ['uWorld', 'vCard', 'caustic'],
      ['uWorld', 'vCard', 'vinyl'],
      ['uMark', 'tongue'],
      ['uStock', 'uLamp', 'uPicture'],
      ['uArc', 'uDetail'],
      ['uSpot', 'uConvection'],
      ['uSun', 'uOccult', 'uGlare'],
      ['uSphere', 'uOne', 'uTwo', 'uThree'],
      ['uBlast', 'uGuest', 'uVisitor'],
      ['uHeat'],
      ['uSeed', 'uTime'],
      ['uGentle', 'uAge', 'float rays'],
      ['uWave0'],
      ['uGhost'],
      ['uRayCount'],
      ['uMode', 'uMotion'],
      ['uMane'],
      ['uPortraits', 'uInspection'],
      ['uHead', 'uOpen', 'uTongue'],
      ['uPortraits', 'uPace'],
      ['uVolume', 'uSpan'],
      ['uWater', 'uReply'],
      ['uWater', 'uLift'],
      ['uInk', 'vLight'],
    ].filter(
      (terms) =>
        !programs.some((source) =>
          terms.every((term) => source.includes(term)),
        ),
    );
    return {
      version: gl.getParameter(gl.VERSION),
      error: gl.getError(),
      missing,
      active: lens.enabled,
      colors: new Set(wave).size,
      painted: wave.some((color, index) => color !== unchangedScene[index]),
      repeatable: wave.every((color, index) => color === replay[index]),
    };
  });
  expect(report.version).toMatch(/^WebGL 1\.0/);
  expect(report.error).toBe(0);
  expect(report.missing).toEqual([]);
  expect(report.active).toBe(true);
  expect(report.colors).toBeGreaterThan(100);
  expect(report.painted).toBe(true);
  expect(report.repeatable).toBe(true);
  expect(errors).toEqual([]);
});
