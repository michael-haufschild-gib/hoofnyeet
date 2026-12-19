import { test, expect, openTitleAt } from './fixtures';
import type { GameController } from '../../lib/game/controller';
declare global {
  interface Window {
    __hoof: GameController;
  }
}

test.use({ preload: false, reducedMotion: 'no-preference' });

test('automatic graphics scaling preserves game state, viewport, input targets and renderer resets', async ({
  page,
}) => {
  await openTitleAt(page, 390, 844);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  const result = await page.evaluate(() => {
    const c = window.__hoof;
    c.setExporting(true);
    const renderer = c.renderer;
    const before = JSON.stringify(c.state);
    const recording = c.recording().frames.length;
    const bounds = renderer.canvas.getBoundingClientRect().toJSON();
    const initialResolution = renderer.app.renderer.resolution;
    for (let i = 0; i < 180; i++) renderer.observeFrame(1 / 30, true);
    renderer.draw(c.state, 0, c.state.time);
    const after = JSON.stringify(c.state);
    const resolution = renderer.app.renderer.resolution;
    const screen = {
      width: renderer.app.screen.width,
      height: renderer.app.screen.height,
    };
    const buffer = {
      width: renderer.canvas.width,
      height: renderer.canvas.height,
    };
    const afterBounds = renderer.canvas.getBoundingClientRect().toJSON();
    renderer.reset();
    renderer.resize();
    return {
      before,
      after,
      recording,
      afterRecording: c.recording().frames.length,
      bounds,
      afterBounds,
      initialResolution,
      resolution,
      screen,
      buffer,
      retainedResolution: renderer.app.renderer.resolution,
    };
  });
  expect(result.after).toBe(result.before);
  expect(result.afterRecording).toBe(result.recording);
  expect(result.afterBounds).toEqual(result.bounds);
  expect(result.resolution).toBe(1);
  expect(result.retainedResolution).toBe(1);
  expect(result.resolution).toBeLessThanOrEqual(result.initialResolution);
  expect(result.buffer.width).toBeCloseTo(result.screen.width, 0);
  expect(result.buffer.height).toBeCloseTo(result.screen.height, 0);
  const target = await page
    .getByRole('button', { name: 'RUN', exact: true })
    .boundingBox();
  expect(target!.y + target!.height).toBeLessThanOrEqual(844);
  await page.evaluate(() => {
    const c = window.__hoof;
    c.setExporting(false);
    c.pause(true);
  });
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeVisible();
  await resume.click();
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.paused))
    .toBe(false);
});

test('a 2x or 3x phone requests a single sharp copy of each title drawing', async ({
  browser,
  baseURL,
}) => {
  for (const [density, widths] of [
    [2, [608, 640]],
    [3, [1088, 1200]],
  ] as const) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: density,
      ignoreHTTPSErrors: true,
    });
    try {
      const downloads: string[] = [];
      const decorations: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (/^\/arcade\/(wordmark|buttercup)-/.test(path)) downloads.push(path);
        if (/^\/arcade\/(arcade-icons|pasture-\d+|crew)\./.test(path))
          decorations.push(path);
      });
      await page.goto('/');
      await expect(
        page.getByRole('button', { name: 'Boop Buttercup' }),
      ).toBeVisible();
      // Match the viewport-sized hint to the final candidate, including
      // engines that ignore the hint and use the WebP fallback.
      const matched = await page.evaluate(() => {
        const hints = Array.from(
          document.querySelectorAll('link[rel="preload"][as="image"]'),
        );
        const avif = document.querySelectorAll(
          '.cover-art source[type="image/avif"]',
        );
        return Array.from(avif).filter((source) =>
          hints.some(
            (hint) =>
              hint.getAttribute('type') === 'image/avif' &&
              hint.getAttribute('imagesrcset') ===
                source.getAttribute('srcset') &&
              hint.getAttribute('imagesizes') === source.getAttribute('sizes'),
          ),
        ).length;
      });
      expect(matched).toBe(2);
      const art = await page
        .locator('.cover-art img')
        .evaluateAll(async (images) => {
          const sizes = [];
          for (const image of images) {
            if (!(image instanceof HTMLImageElement))
              throw new Error('Expected cover artwork');
            await image.decode();
            // currentSrc is density corrected. Measure the selected file directly.
            const source = new Image();
            source.src = image.currentSrc;
            await source.decode();
            const width = Math.min(
              image.clientWidth,
              (image.clientHeight * source.naturalWidth) / source.naturalHeight,
            );
            sizes.push({
              pixels: source.naturalWidth,
              display: width * devicePixelRatio,
            });
          }
          return sizes;
        });
      expect(art.map((image) => image.pixels)).toEqual(widths);
      for (const { pixels, display } of art)
        expect(pixels).toBeGreaterThanOrEqual(display);
      expect(downloads).toHaveLength(2);
      expect(decorations.sort()).toEqual([
        expect.stringMatching(/^\/arcade\/arcade-icons\.(webp|avif)$/),
        expect.stringMatching(/^\/arcade\/pasture-960\.(webp|avif)$/),
      ]);
    } finally {
      await page.close();
    }
  }
});

test('poster motion pauses under Help, settles and sails again on a boop', async ({
  page,
}) => {
  await openTitleAt(page, 390, 844);
  const sky = page.locator('.sky-scene');
  const moving = () =>
    sky.evaluate(
      (scene) =>
        scene
          .getAnimations({ subtree: true })
          .filter(
            (a) =>
              a.playState === 'running' &&
              (a.effect?.getTiming().iterations ?? 1) > 1,
          ).length,
    );
  expect(await moving()).toBe(9);
  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  const guide = page.getByRole('dialog', {
    name: 'How to play',
    exact: true,
  });
  await expect(guide).toBeVisible();
  expect(await moving()).toBe(0);
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await expect.poll(moving).toBe(9);
  const boop = page.getByRole('button', { name: 'Boop Buttercup' });
  for (const call of ['B’GAWK!', 'OINK!']) {
    await sky.evaluate((scene) => {
      for (const run of scene.getAnimations({ subtree: true }))
        if (Number.isFinite(run.effect?.getTiming().iterations)) run.finish();
    });
    await expect(page.locator('.sky-surprise')).toHaveCount(0);
    expect(await moving()).toBe(0);
    await boop.click();
    await expect(page.locator('.sky-surprise')).toHaveText(call);
    expect(await moving()).toBe(9);
  }
});

test('reduced poster motion never stores a visitor to throw later', async ({
  page,
}) => {
  await openTitleAt(page, 390, 844);
  const boop = page.getByRole('button', { name: 'Boop Buttercup' });
  const visitor = page.locator('.sky-surprise');
  await boop.click();
  await expect(visitor).toHaveText('B’GAWK!');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(visitor).toHaveCount(0);
  await boop.click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(visitor).toHaveCount(0);
  await page.evaluate(() => window.__hoof.setPreference('reduced', true));
  await expect(page.locator('main')).toHaveClass(/reduced-motion/);
  await boop.click();
  await expect(visitor).toHaveCount(0);
  await page.evaluate(() => window.__hoof.setPreference('reduced', false));
  await expect(page.locator('main')).not.toHaveClass(/reduced-motion/);
  await expect(visitor).toHaveCount(0);
  await boop.click();
  await expect(visitor).toHaveText('FIRED!');
});
