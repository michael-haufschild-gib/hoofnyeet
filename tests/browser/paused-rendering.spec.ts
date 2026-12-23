import { quickCountdown, resumePlay } from './inputs';
import { test, expect, openArena } from './fixtures';
import { openFrozenScene } from './scene-fixture';

declare global {
  interface Window {
    __pausedPaints: number;
    __pausedPixels: string;
    __pausedPublishes: number;
    __requestedFrames: number;
  }
}

test('paused play stops redundant painting while resize, outfits and resume still update', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.__requestedFrames = 0;
    window.requestAnimationFrame = (callback) => {
      window.__requestedFrames++;
      return request(callback);
    };
  });
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'RESUME', exact: true }),
  ).toBeVisible();
  const frozen = await page.evaluate(() => {
    const c = window.__hoof;
    const draw = c.renderer.draw.bind(c.renderer);
    const publish = c.publish.bind(c);
    window.__pausedPaints = window.__pausedPublishes = 0;
    c.renderer.draw = (...args) => {
      window.__pausedPaints++;
      draw(...args);
      // Capture the drawing buffer before presentation. The opaque pause
      // dialog can sit directly over the hat in a compositor screenshot.
      if (c.state.paused) window.__pausedPixels = c.renderer.canvas.toDataURL();
    };
    c.publish = () => {
      window.__pausedPublishes++;
      publish();
    };
    return { time: c.state.time, x: c.state.x, round: c.state.round };
  });
  // Let the pause overlay finish its layout; then observe a real quiet interval.
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    window.__requestedFrames = 0;
    window.__pausedPaints = window.__pausedPublishes = 0;
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__pausedPaints)).toBe(0);
  expect(await page.evaluate(() => window.__pausedPublishes)).toBe(0);
  expect(await page.evaluate(() => window.__requestedFrames)).toBe(0);

  const size = page.viewportSize()!;
  await page.setViewportSize({
    width: size.width - 24,
    height: size.height - 20,
  });
  await expect
    .poll(() => page.evaluate(() => window.__pausedPaints))
    .toBeGreaterThan(0);
  await page.waitForTimeout(200);
  const resized = await page.evaluate(() => window.__pausedPaints);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__pausedPaints)).toBe(resized);

  const oldImage = await page.evaluate(() => window.__pausedPixels);
  const equipped = await page.evaluate(() => {
    const c = window.__hoof;
    // Surprise Funeral already puts a party cap on the default helmet.
    // The bundled crown changes the silhouette even on that Quick deal.
    c.save.hats.push('crown');
    c.setPreference('hat', 'crown');
    return c.renderer.hat;
  });
  expect(equipped).toBe('crown');
  await expect
    .poll(() => page.evaluate(() => window.__pausedPaints))
    .toBeGreaterThan(resized);
  const newImage = await page.evaluate(() => window.__pausedPixels);
  expect(newImage !== oldImage).toBe(true);
  expect(
    await page.evaluate(() => {
      const s = window.__hoof.state;
      return { time: s.time, x: s.x, round: s.round };
    }),
  ).toEqual(frozen);
  await page.waitForTimeout(200);
  const outfitted = await page.evaluate(() => window.__pausedPaints);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__pausedPaints)).toBe(outfitted);

  await resumePlay(page, frozen.time);
  expect(await page.evaluate(() => window.__pausedPaints)).toBeGreaterThan(
    outfitted,
  );
  expect(errors).toEqual([]);
});

test('the first draw after a long pause still runs due Pixi cleanup once', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const counts = await page.evaluate(() => {
    const app = window.__hoof.renderer.app;
    const gc = app.renderer.gc;
    const run = gc.run.bind(gc);
    let calls = 0;
    gc.run = () => {
      calls++;
      run();
    };
    // Move only this pair of synchronous renders past the 30 s deadline.
    const later = performance.now() + 31_000;
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: () => later,
    });
    try {
      app.render();
      const first = calls;
      app.render();
      return { first, second: calls };
    } finally {
      Reflect.deleteProperty(performance, 'now');
      gc.run = run;
    }
  });
  expect(counts).toEqual({ first: 1, second: 1 });
  expect(errors).toEqual([]);
});
