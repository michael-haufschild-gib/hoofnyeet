import { test, expect } from './fixtures';
import { resumePlay } from './inputs';
import type { Shader, WebGLRenderer } from 'pixi.js';
import type { GameController } from '../../lib/game/controller';
declare global {
  interface Window {
    __hoof: GameController;
    __contextLoss: WEBGL_lose_context;
    __restorationOrder: string[];
    __restorationFrames: number;
  }
}

test('graphics interruption pauses the attempt and restores illustrated rendering before manual resume', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const supported = await page.evaluate(() => {
    const extension = (
      window.__hoof.renderer.app.renderer as WebGLRenderer
    ).gl.getExtension('WEBGL_lose_context');
    if (extension) window.__contextLoss = extension;
    return !!extension;
  });
  test.skip(
    !supported,
    'Browser does not expose the context-loss test extension',
  );
  await page.evaluate(() => {
    const c = window.__hoof;
    window.__restorationOrder = [];
    window.__restorationFrames = 0;
    let restored = false;
    c.renderer.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        window.__restorationOrder.push('event');
      },
      { once: true },
    );
    const restore = c.renderer.restoreGraphics.bind(c.renderer);
    c.renderer.restoreGraphics = (...args) => {
      window.__restorationOrder.push('rebuild');
      restore(...args);
      restored = true;
    };
    const draw = c.renderer.draw.bind(c.renderer);
    c.renderer.draw = (...args) => {
      if (restored) window.__restorationFrames++;
      return draw(...args);
    };
    c.save.rounds = 3;
    c.setPreference('pony', 'bubblegum');
  });
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => {
    const c = window.__hoof;
    return c.screen === 'game' && c.state.phase === 'runup';
  });
  await page.evaluate(() => window.__contextLoss.loseContext());
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.paused), {
      timeout: 3000,
    })
    .toBe(true);
  await expect(page.getByText('The picture needs a moment.')).toBeVisible();
  const frozen = await page.evaluate(() => {
    const c = window.__hoof;
    return {
      time: c.state.time,
      x: c.state.x,
      distance: c.state.distance,
      attempt: c.run!.attempt,
    };
  });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__hoof.state.time)).toBe(frozen.time);
  await page.evaluate(() => window.__contextLoss.restoreContext());
  await expect(page.getByText('The picture needs a moment.')).not.toBeVisible();
  expect(await page.evaluate(() => window.__restorationOrder)).toEqual([
    'event',
    'rebuild',
  ]);
  expect(
    await page.evaluate(() => {
      const c = window.__hoof;
      return {
        time: c.state.time,
        x: c.state.x,
        distance: c.state.distance,
        attempt: c.run!.attempt,
      };
    }),
  ).toEqual(frozen);
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  // Controller must repaint the recovered picture even while paused. Calling
  // draw directly below cannot substitute for the actual restoration frame.
  await expect
    .poll(() => page.evaluate(() => window.__restorationFrames))
    .toBeGreaterThan(0);
  // These meshes cannot have drawn during run-up. Their native programs
  // still have to be ready before a tap can resume the interrupted attempt.
  const landing = await page.evaluate(() => {
    const r = window.__hoof.renderer;
    const { renderer } = r.app;
    if (!('gl' in renderer)) throw new Error('Expected restored WebGL');
    const programs: object = Reflect.get(renderer.shader, '_programDataHash');
    const layer = r.deluge?.view;
    const parked = layer?.children.length === 0;
    if (parked) layer.resume();
    const splash = layer?.getChildByLabel('fresh-jam', true);
    if (parked) layer.park();
    return [
      splash,
      r.riot?.wings.getChildByLabel('sketch-retina', true),
      r.jet?.view,
      r.monocle?.view,
    ].map((mesh) => {
      if (!mesh) return null;
      const shader: Shader | undefined = Reflect.get(mesh, 'shader');
      return shader && Object.hasOwn(programs, shader.glProgram._key)
        ? mesh.label
        : null;
    });
  });
  expect(landing).toEqual([
    'fresh-jam',
    'sketch-retina',
    'pig-turbo',
    'brass-monocle',
  ]);
  const ground = await page.evaluate(() => {
    const r = window.__hoof.renderer;
    r.draw(window.__hoof.state, 0, window.__hoof.state.time);
    const gl = (r.app.renderer as WebGLRenderer).gl;
    const { width } = r.canvas;
    const row = () => {
      const pixels = new Uint8Array(width * 4);
      gl.readPixels(
        0,
        Math.floor(20 * r.app.renderer.resolution),
        width,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      return pixels;
    };
    // At phone landscape height this row crosses the roadside silhouettes.
    // Exclude those in both pictures so every restored tile can contribute.
    const { terrain, decor } = r;
    const showDecor = decor.visible;
    const showTerrain = terrain.visible;
    const compare = () => {
      try {
        decor.visible = false;
        r.app.render();
        const painted = row();
        terrain.visible = false;
        r.app.render();
        return { painted, backdrop: row() };
      } finally {
        terrain.visible = showTerrain;
        decor.visible = showDecor;
        r.app.render();
      }
    };
    const { painted, backdrop } = compare();
    let covered = 0;
    let opaque = true;
    for (let i = 0; i < painted.length; i += 4) {
      opaque &&= painted[i + 3] === 255;
      if (
        painted[i] !== backdrop[i] ||
        painted[i + 1] !== backdrop[i + 1] ||
        painted[i + 2] !== backdrop[i + 2]
      )
        covered++;
    }
    return { opaque, fraction: covered / width };
  });
  expect(ground.opaque).toBe(true);
  expect(ground.fraction, 'restored ground must cover the sky').toBeGreaterThan(
    0.95,
  );
  await resumePlay(page, frozen.time);
  await page.screenshot({
    path: `output/playwright/recovered-${info.project.name}.png`,
  });
});
