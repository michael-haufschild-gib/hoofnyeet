import { expectCourseTextures } from './scene-fixture';
import { test, expect, expectWholeStage } from './fixtures';

declare global {
  interface Window {
    __stuckPixels?: {
      image: HTMLImageElement;
      othersDone: () => boolean;
      interrupt: () => void;
    };
    __stuckPhysics?: { signal?: AbortSignal | null; interrupt: () => void };
  }
}

test.use({ preload: false, firstRun: true });

test('without ImageBitmap a stalled portrait can retry and the old image cannot replace it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.install();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'createImageBitmap', { value: undefined });
    const native = Reflect.get(HTMLImageElement.prototype, 'decode');
    let decoding = 0;
    HTMLImageElement.prototype.decode = function (this: HTMLImageElement) {
      const decoded: Promise<void> = Reflect.apply(native, this, []);
      if (
        window.__stuckPixels ||
        !this.src.endsWith('/art/sprites/torso.webp')
      ) {
        decoding++;
        return decoded.finally(() => {
          decoding--;
        });
      }
      return decoded.then(
        () =>
          new Promise<void>((_, reject) => {
            window.__stuckPixels = {
              image: this,
              othersDone: () => decoding === 0,
              interrupt: () => reject(new Error('Late image interruption')),
            };
          }),
      );
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Pony & hats', exact: true }).click();
  // A successful sibling renews the shared inactivity deadline. Advance
  // the clock only once the torso is the sole unfinished decode.
  await page.waitForFunction(() => window.__stuckPixels?.othersDone());
  await page.clock.fastForward(20_001);
  const retry = page.getByRole('button', { name: 'Retry preview' });
  await expect(retry).toBeVisible();
  expect(
    await page.evaluate(() => window.__stuckPixels?.image.hasAttribute('src')),
  ).toBe(false);
  await retry.click();
  await expect(
    page.locator('img[src^="data:image/png"]').first(),
  ).toBeVisible();
  const source = await page.evaluate(() => {
    window.__stuckPixels?.interrupt();
    const renderer = window.__hoof.renderer;
    const torso = renderer.textures.torso?.source;
    const image = torso?.resource;
    return {
      healthy: image instanceof HTMLImageElement && image.naturalWidth > 0,
      replaced: image !== window.__stuckPixels?.image,
      alpha: torso?.alphaMode,
    };
  });
  await expectWholeStage(page);
  expect(source).toEqual({
    healthy: true,
    replaced: true,
    alpha: 'premultiply-alpha-on-upload',
  });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a stalled engine download aborts before a successful retry on the same course', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const native = window.fetch.bind(window);
    window.fetch = (url, options) => {
      if (
        typeof url !== 'string' ||
        !/\.wasm(?:$|\?)/.test(url) ||
        window.__stuckPhysics
      )
        return native(url, options);
      return new Promise<Response>((_, reject) => {
        window.__stuckPhysics = {
          signal: options?.signal,
          interrupt: () => reject(new Error('Late connection failure')),
        };
      });
    };
  });
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  // Wait until only physics remains so jumping the clock cannot expire
  // unrelated downloads on a slow phone.
  await page.waitForFunction(
    () =>
      window.__stuckPhysics &&
      (window.__hoof.preparation?.progress ?? 0) >= 0.899,
  );
  await page.clock.fastForward(20_001);
  await expect(page.getByRole('alert')).toContainText(
    /collision engine timed out/i,
  );
  const held = await page.evaluate(() => ({
    aborted: window.__stuckPhysics?.signal?.aborted,
    attempt: window.__hoof.run?.attempt,
    seed: window.__hoof.run?.seed,
    insurance: window.__hoof.run?.insurance,
  }));
  expect(held.aborted).toBe(true);
  expect(held.attempt).toBe(0);
  await page.getByRole('button', { name: 'TRY AGAIN', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  await expectCourseTextures(page);
  const resumed = await page.evaluate(() => {
    window.__stuckPhysics?.interrupt();
    const game = window.__hoof;
    return {
      attempt: game.run?.attempt,
      seed: game.run?.seed,
      insurance: game.run?.insurance,
      pending: game.renderer.app.renderer.prepare.getQueue().length,
    };
  });
  await expectWholeStage(page);
  expect(resumed).toEqual({
    attempt: 1,
    seed: held.seed,
    insurance: held.insurance,
    pending: 0,
  });
  await expect(page.getByRole('alert')).not.toBeVisible();
  expect(failures).toEqual([]);
});
