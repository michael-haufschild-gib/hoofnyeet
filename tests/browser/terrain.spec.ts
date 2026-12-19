import { openFrozenScene } from './scene-fixture';
import { test, expect, type Page } from './fixtures';
import type { Graphics, Sprite, Texture } from 'pixi.js';
import type { WorldDefinition, WorldId } from '../../lib/game/content';

test('every world rasterizes the opaque ground once without seams and preserves it through graphics recovery', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const c = window.__hoof;
    const r = c.renderer;
    const native = r as unknown as {
      terrainTextures: Map<WorldId, Texture>;
      terrainTiles: Sprite[];
      groundBase: Graphics;
    };
    const simPath = '/lib/game/simulation.ts';
    const contentPath = '/lib/game/content.ts';
    const { WORLDS } = await import(contentPath);
    const { createGame } = await import(simPath);
    const state = createGame();
    Object.assign(state, {
      phase: 'flight',
      launched: true,
      x: 2400,
      y: -180,
      time: 3,
      sceneTime: 3,
    });
    const checks = [];
    const joints = [];
    for (const course of WORLDS as WorldDefinition[]) {
      const world = course.id;
      await r.prepareLevel(world, 'buttercup');
      state.world = world;
      r.draw(state, 0, 3);
      const texture = native.terrainTextures.get(world)!;
      const image = r.app.renderer.extract.pixels(texture);
      const pixels = image.pixels;
      let transparentEdgePixels = 0;
      for (let y = 0; y < image.height; y++) {
        for (const x of [0, image.width - 1]) {
          if (pixels[(y * image.width + x) * 4 + 3] !== 255)
            transparentEdgePixels++;
        }
      }
      const ground = native.terrainTiles.find((tile) => tile.visible);
      if (!ground) throw new Error('No ground under the pony');
      const fill = native.groundBase.getBounds();
      const overlap = ground.getBounds().maxY - fill.minY;
      // The zero plane is under the hooves. Leave a visible shoulder behind
      // that line and paint the foreground lip within even a short shot.
      const bands = new Set<string>();
      for (let i = 0; i < 55; i++) {
        const offset = Math.floor((i * image.height) / 360) * image.width * 4;
        bands.add(pixels.slice(offset, offset + 3).join(','));
      }
      checks.push({
        world,
        width: texture.width,
        height: texture.height,
        shoulder: -ground.y,
        colors: bands.size,
        transparentEdgePixels,
        overlap,
        coversBottom: fill.minX <= 0 && fill.maxX >= r.w && fill.maxY >= r.h,
        tint: native.groundBase.tint,
        ground: Number.parseInt(course.ground.slice(1), 16),
      });
      if (['carnival', 'office', 'afterlife'].includes(world)) {
        const dominant = (coordinates: [number, number][]) => {
          const frequency = new Map<string, number>();
          for (const [x, y] of coordinates) {
            const offset = (y * image.width + x) * 4;
            const color = Array.from(pixels.slice(offset, offset + 4)).join(
              ',',
            );
            frequency.set(color, (frequency.get(color) ?? 0) + 1);
          }
          return [...frequency].sort((a, b) => b[1] - a[1])[0][0];
        };
        const column = (x: number): [number, number][] =>
          Array.from({ length: 270 }, (_, i) => [
            x,
            Math.floor(((80 + i) * image.height) / 360),
          ]);
        const stride = world === 'office' ? 128 : 64;
        const jointX = Math.floor((stride * image.width) / 1024);
        joints.push({
          world,
          seam: [dominant(column(image.width - 1)), dominant(column(0))],
          internal: [dominant(column(jointX - 1)), dominant(column(jointX))],
        });
      }
    }
    state.world = 'candy';
    r.draw(state, 0, 3);
    const before = r.canvas.toDataURL();
    r.restoreGraphics();
    r.draw(state, 0, 3);
    return { checks, joints, restored: before === r.canvas.toDataURL() };
  });
  await info.attach('tile-footprints', {
    body: JSON.stringify(report),
    contentType: 'application/json',
  });
  for (const row of report.checks) {
    expect(row.width, row.world).toBe(1024);
    expect(row.height, row.world).toBe(360);
    expect(row.transparentEdgePixels, row.world).toBe(0);
    expect(row.overlap, row.world).toBeGreaterThan(0);
    expect(row.overlap, row.world).toBeLessThanOrEqual(2);
    expect(row.coversBottom, row.world).toBe(true);
    expect(row.tint, row.world).toBe(row.ground);
    expect(row.shoulder, row.world).toBeGreaterThanOrEqual(8);
    expect(row.shoulder, row.world).toBeLessThanOrEqual(16);
    expect(row.colors, row.world).toBeGreaterThanOrEqual(5);
  }
  expect(report.restored).toBe(true);
  expect(errors).toEqual([]);
  for (const joint of report.joints)
    expect(joint.seam, joint.world).toEqual(joint.internal);
  await page.screenshot({
    path: `output/playwright/polish-20260910/terrain-${info.project.name}.png`,
  });
});

async function openFrozenGL(page: Page) {
  const errors = await openFrozenScene(page);
  const gpu = await page.evaluateHandle(() => {
    const r = window.__hoof.renderer;
    const native = r.app.renderer;
    if (!('gl' in native)) throw new Error('Expected WebGL');
    return { r, native };
  });
  return { gpu, errors };
}

test('revisiting courses and pony palettes keeps every antialiased pixel without retaining multisample buffers', async ({
  page,
}) => {
  const { gpu, errors } = await openFrozenGL(page);
  const report = await gpu.evaluate(({ r, native }) => {
    const generate = native.generateTexture.bind(native);
    const scratch: WebGLRenderbuffer[] = [];
    const prints: ReturnType<typeof native.extract.pixels>[] = [];
    native.generateTexture = (input) => {
      const strip = generate(input);
      const target = native.renderTarget.getRenderTarget(strip);
      const gpu = native.renderTarget.getGpuRenderTarget(target);
      scratch.push(...gpu.msaaRenderBuffer);
      prints.push(native.extract.pixels(strip));
      return strip;
    };
    try {
      const pictures = [
        () => r.terrainTexture('moon'),
        () => r.terrainTexture('candy'),
        () => r.ponyTexture('head', 'pistachio'),
        () => r.ponyTexture('tail', 'midnight'),
      ];
      const first = pictures.map((picture) => picture());
      const identical = pictures.map((picture, index) => {
        const texture = picture();
        const original = prints[index];
        if (!original || texture !== first[index]) return false;
        const copy = native.extract.pixels(texture);
        return (
          copy.width === original.width &&
          copy.height === original.height &&
          copy.pixels.every((value, i) => value === original.pixels[i])
        );
      });
      return {
        identical,
        printed: prints.length,
        msaa: native.context.supports.msaa,
        sampled: scratch.length,
        retained: scratch.filter((buffer) => native.gl.isRenderbuffer(buffer))
          .length,
        error: native.gl.getError(),
      };
    } finally {
      native.generateTexture = generate;
    }
  });
  expect(report.printed).toBe(4);
  expect(report.sampled).toBe(report.msaa ? 4 : 0);
  expect(report.identical).toEqual([true, true, true, true]);
  expect(report.error).toBe(0);
  expect(errors).toEqual([]);
  expect(report.retained).toBe(0);
});

test('a failed terrain copy frees both textures before a retry, and WebGL1 needs no copy', async ({
  page,
}) => {
  const { gpu, errors } = await openFrozenGL(page);
  const report = await gpu.evaluate(({ r, native }) => {
    const generated: Texture[] = [];
    const generate = native.generateTexture.bind(native);
    native.generateTexture = (input) => {
      const image = generate(input);
      generated.push(image);
      return image;
    };
    const targets = native.renderTarget;
    const copy = targets.copyToTexture.bind(targets);
    targets.copyToTexture = (_from, to) => {
      generated.push(to);
      throw new Error('Scratch copy interrupted');
    };
    let failure = '';
    try {
      r.terrainTexture('office');
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      failure = error.message;
    } finally {
      targets.copyToTexture = copy;
      native.generateTexture = generate;
    }
    const cached = r.terrainTextures.has('office');
    const result = r.terrainTexture('office');
    return {
      msaa: native.context.supports.msaa,
      failure,
      cached,
      retired: generated.map((t) => t.destroyed),
      pixels: native.extract.pixels(result).pixels.length,
      width: result.source.pixelWidth,
      height: result.source.pixelHeight,
      error: native.gl.getError(),
    };
  });
  expect(report.failure).toBe(report.msaa ? 'Scratch copy interrupted' : '');
  expect(report.cached).toBe(!report.msaa);
  expect(report.retired).toEqual(report.msaa ? [true, true] : [false]);
  expect(report.width).toBeGreaterThanOrEqual(1024);
  expect(report.height).toBeGreaterThanOrEqual(360);
  expect(report.pixels).toBe(4 * report.width * report.height);
  expect(report.error).toBe(0);
  expect(errors).toEqual([]);
});

test('a full tour sheds old GPU scenery and restores the same ground without a second download', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.webp')) requested.push(path);
  });
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const c = window.__hoof;
    const r = c.renderer,
      native = r.app.renderer;
    const contentPath = '/lib/game/content.ts';
    const simPath = '/lib/game/simulation.ts';
    const { WORLDS, worldById } = await import(contentPath);
    const { createGame } = await import(simPath);
    const courses: WorldDefinition[] = WORLDS;
    const state = Object.assign(createGame(), {
      phase: 'flight',
      launched: true,
      x: 2300,
      y: -180,
      time: 3,
      sceneTime: 3,
    });
    async function visit(id: WorldId) {
      r.reset();
      await r.prepareLevel(id, 'pistachio');
      state.world = id;
      r.draw(state, 0, 3);
    }
    function readPrint(image: ImageBitmap | HTMLImageElement) {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Missing sky readback context');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    await visit('moon');
    const first = r.terrainTextures.get('moon');
    const sky = r.backgrounds.get('moon');
    if (!first || !sky) throw new Error('Missing Moon drawing');
    const original: ImageBitmap | HTMLImageElement = sky.source.resource;
    const image = readPrint(original);
    const expected = native.extract.pixels(first);
    for (const { id } of courses) if (id !== 'moon') await visit(id);
    const held = [...r.terrainTextures.values()].reduce(
      (sum, texture) =>
        sum + texture.source.pixelWidth * texture.source.pixelHeight,
      0,
    );
    const evicted = !sky.source._gpuData[native.uid];
    const decoded = r.backgrounds.size;
    const released =
      !sky.source.resource &&
      ('close' in original
        ? original.width === 0
        : !original.hasAttribute('src'));
    // A sustained frame-rate drop must not blur the original print.
    for (let i = 0; i < 160; i++) r.observeFrame(1 / 30, true);
    await r.prepareLevel('moon', 'pistachio');
    const copy = r.terrainTextures.get('moon');
    if (!copy) throw new Error('Moon ground missing on return');
    const actual = native.extract.pixels(copy);
    const uploaded =
      r.backgrounds.get('moon') === sky &&
      Boolean(sky.source._gpuData[native.uid]);
    const printed = readPrint(sky.source.resource);
    r.restoreGraphics();
    const restored = native.extract.pixels(r.terrainTexture('moon'));
    return {
      file: worldById('moon').art,
      held,
      evicted,
      decoded,
      released,
      exactSky:
        image.length === printed.length &&
        image.every((p, i) => printed[i] === p),
      returned: uploaded,
      restored:
        restored.width === expected.width &&
        restored.height === expected.height &&
        expected.pixels.every((p, i) => restored.pixels[i] === p),
      exact:
        actual.width === expected.width &&
        actual.height === expected.height &&
        expected.pixels.every((p, i) => actual.pixels[i] === p),
      queue: native.prepare.getQueue().length,
    };
  });
  expect(report.held).toBeLessThanOrEqual(3 * 2048 * 720);
  expect(report.evicted).toBe(true);
  expect(report.decoded).toBeLessThanOrEqual(4);
  expect(report.released).toBe(true);
  expect(report.exactSky).toBe(true);
  expect(report.returned).toBe(true);
  expect(report.restored).toBe(true);
  expect(report.exact).toBe(true);
  expect(report.queue).toBe(0);
  expect(requested.filter((path) => path === report.file)).toHaveLength(1);
  expect(errors).toEqual([]);
});
