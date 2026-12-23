import { test, expect, openArena } from './fixtures';
import type {
  Filter,
  GlProgram,
  Mesh,
  MeshGeometry,
  Shader,
  WebGLRenderer,
} from 'pixi.js';
import type { CombustionEffects } from '../../lib/game/effects/combustion';
import type { RocketExhaust } from '../../lib/game/effects/rocket-exhaust';

test('course preparation compiles every effect pipeline and preserves live state on warmup or failure', async ({
  page,
}) => {
  const errors = await openArena(page);
  const report = await page.evaluate(async () => {
    const c = window.__hoof,
      r = c.renderer;
    c.setExporting(true);
    const effects = r as unknown as {
      impactEffects: {
        bursts: { rays: Mesh<MeshGeometry, Shader> }[];
        portal: Mesh<MeshGeometry, Shader>;
        lens: { filter: Filter };
      };
      carnageEffects: { combustion: CombustionEffects };
      perkEffects: { exhaust: RocketExhaust };
    };
    const native = r.app.renderer as WebGLRenderer;
    const filters = [effects.impactEffects.lens.filter];
    const meshes = [
      effects.impactEffects.bursts[0].rays,
      effects.impactEffects.portal,
      effects.carnageEffects.combustion.flames[0],
      effects.perkEffects.exhaust.flames[0],
    ];
    const shader = native.shader as unknown as {
      _programDataHash: Record<string, unknown>;
    };
    await r.prepareLevel(
      'farm',
      'buttercup',
      undefined,
      'ghost',
      undefined,
      undefined,
      ['rocket'],
    );
    // Warmup selects GLSL 300 on WebGL2. Inspect the programs that the
    // live stage will actually bind, after it knows the context version.
    const programs = [
      ...filters.map((f) => f.glProgram!),
      ...meshes.map((m) => m.shader!.glProgram!),
    ] as GlProgram[];
    const resident = programs.map((p) => !!shader._programDataHash[p._key]);
    const beforePrograms = Object.keys(shader._programDataHash);
    const path = '/lib/game/effects/shaders/prepare-pipelines.ts',
      simPath = '/lib/game/simulation.ts',
      contentPath = '/lib/game/content.ts';
    const { prepareFilters, prepareMesh } = await import(path),
      sim = await import(simPath),
      content = await import(contentPath);
    const state = sim.createGame();
    Object.assign(state, {
      phase: 'flight',
      launched: true,
      x: 2500,
      y: -190,
      vx: 400,
      vy: -80,
      equipment: ['rocket'],
      mod: content.modifiers(['rocket']),
      time: 1,
      sceneTime: 1,
    });
    r.event({
      kind: 'crunch',
      sound: 'explosion',
      id: 'warm-live',
      x: 2500,
      y: -190,
      time: 0.85,
      sceneTime: 0.85,
    });
    r.draw(state, 0, 1);
    const gl = native.gl;
    const onCanvas = () =>
      !gl.isContextLost() &&
      gl.getParameter(gl.FRAMEBUFFER_BINDING) === null &&
      gl.getError() === gl.NO_ERROR;
    const status = () =>
      JSON.stringify({
        filters: filters.map((f) => ({
          enabled: f.enabled,
          uniforms: Object.values(f.resources).map((resource) =>
            'uniforms' in resource ? resource.uniforms : null,
          ),
        })),
        meshes: meshes.map((m) => ({
          x: m.x,
          y: m.y,
          scale: [m.scale.x, m.scale.y],
          rotation: m.rotation,
          visible: m.visible,
          uniforms: Object.values(m.shader!.resources).map((resource) =>
            'uniforms' in resource ? resource.uniforms : null,
          ),
        })),
      });
    const before = status(),
      children = r.app.stage.children.length;
    prepareFilters(native, filters);
    for (const mesh of meshes) prepareMesh(native, mesh);
    const untouched = status() === before;
    r.draw(state, 1, 100);
    const backOnCanvas = onCanvas() && status() === before;
    const generate = native.generateTexture.bind(native);
    native.generateTexture = () => {
      throw new Error('GPU allocation interrupted');
    };
    let failures = 0;
    try {
      try {
        prepareFilters(native, filters);
      } catch {
        failures++;
      }
      try {
        prepareMesh(native, meshes[0]);
      } catch {
        failures++;
      }
    } finally {
      native.generateTexture = generate;
    }
    const failureUntouched = status() === before;
    r.draw(state, 0, 1);
    const recovered = onCanvas() && status() === before;
    return {
      resident,
      untouched,
      backOnCanvas,
      failures,
      failureUntouched,
      recovered,
      childrenUnchanged: children === r.app.stage.children.length,
      newPrograms: Object.keys(shader._programDataHash).filter(
        (key) => !beforePrograms.includes(key),
      ),
      programKeys: programs.map((p) => p._key),
    };
  });
  expect(report.resident).toEqual([true, true, true, true, true]);
  expect(report.untouched).toBe(true);
  expect(report.backOnCanvas).toBe(true);
  expect(report.failures).toBe(2);
  expect(report.failureUntouched).toBe(true);
  expect(report.recovered).toBe(true);
  expect(report.childrenUnchanged).toBe(true);
  expect(report.newPrograms).toEqual([]);
  const restored = await page.evaluate(async (keys) => {
    const c = window.__hoof;
    const native = c.renderer.app.renderer as WebGLRenderer;
    const loss = native.gl.getExtension('WEBGL_lose_context');
    if (!loss) return null;
    await new Promise<void>((resolve) => {
      c.renderer.canvas.addEventListener(
        'webglcontextrestored',
        () => {
          // Controller's earlier listener schedules its restoration first.
          setTimeout(resolve, 0);
        },
        { once: true },
      );
      loss.loseContext();
      setTimeout(() => loss.restoreContext(), 100);
    });
    const shader = native.shader as unknown as {
      _programDataHash: Record<string, unknown>;
    };
    return keys.map((key) => !!shader._programDataHash[key]);
  }, report.programKeys);
  if (restored) expect(restored).toEqual([true, true, true, true, true]);
  expect(errors).toEqual([]);
});

test('a moving surgical seam draws both edges without linking a new program mid-crash', async ({
  page,
}) => {
  const errors = await openArena(page);
  const proof = await page.evaluate(async () => {
    window.__hoof.setExporting(true);
    const r = window.__hoof.renderer;
    await r.prepareLevel('farm', 'buttercup', undefined, 'spring', undefined, {
      opening: 'bubbles',
      apex: 'rally',
      finale: 'surgery',
    });
    const path = '/lib/game/effects/surgery/thread.ts';
    const { Thread }: typeof import('../../lib/game/effects/surgery/thread') =
      await import(path);
    const thread = new Thread();
    const native = r.app.renderer as WebGLRenderer;
    const shader = native.shader as unknown as {
      _programDataHash: Record<string, unknown>;
    };
    const frame = r.app.screen.clone();
    frame.width = 112;
    frame.height = 110;
    const before = Object.keys(shader._programDataHash);
    const sample = (sag: number) => {
      thread.begin(120);
      for (let row = 0; row < 6; row++) {
        const y = row * 17 + 8;
        thread.join({ x: 5, y }, { x: 105, y }, sag);
      }
      thread.end();
      const { pixels } = native.extract.pixels({
        target: thread.view,
        frame,
        resolution: 1,
      });
      let silk = 0,
        ink = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if ((pixels[i + 3] ?? 0) < 180) continue;
        if ((pixels[i] ?? 0) > 160) silk++;
        else ink++;
      }
      return { silk, ink, pixels };
    };
    try {
      const a = sample(-4),
        b = sample(4);
      const change = a.pixels.filter((v, i) => v !== b.pixels[i]).length;
      return {
        ink: a.ink,
        silk: a.silk,
        change,
        linked: Object.keys(shader._programDataHash).filter(
          (key) => !before.includes(key),
        ),
      };
    } finally {
      thread.dispose();
      thread.view.destroy({ children: true });
    }
  });
  expect(proof.ink).toBeGreaterThan(850);
  expect(proof.silk).toBeGreaterThan(850);
  expect(proof.change).toBeGreaterThan(2000);
  expect(proof.linked).toEqual([]);
  expect(errors).toEqual([]);
});
