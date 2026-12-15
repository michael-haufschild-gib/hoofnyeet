import sharp from 'sharp';
import { expect, openArena, test } from './fixtures';
import { quickCountdown } from './inputs';

test('crash commentary leaves the sky intact at the opposite edge', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium');
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.keyboard.press('ArrowUp');
  await page.locator('.ticker.has-commentary').waitFor();
  // Read compositor output. The WebGL pixels underneath the black band are fine.
  const frame = await page.screenshot();
  const sky = await sharp(frame)
    .extract({ left: 0, top: 1, width: 667, height: 3 })
    .removeAlpha()
    .raw()
    .toBuffer();
  expect(sky.filter((channel) => channel > 10).length).toBeGreaterThan(
    sky.length / 2,
  );
  expect(errors).toEqual([]);
});
