import { earnedTour } from '../support/earned-tour';
import sharp from 'sharp';
import { expect, openArena, test } from './fixtures';
import { quickCountdown, waitForTakeoff } from './inputs';
import { course, stage } from './result-field';

test('crash commentary leaves the sky intact at the opposite edge', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium');
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.keyboard.press('a');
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

test('picking a perk runs straight into local evidence and the boss threat on the following gallop', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  for (const [stops, words] of [
    [1, 'The baler’s crowing at dawn.'],
    [2, '“I’ve never swallowed a cock.”'],
  ] as const) {
    await page.setViewportSize(
      stops === 1 ? { width: 320, height: 568 } : { width: 568, height: 320 },
    );
    await page.evaluate((earned) => {
      const c = window.__hoof;
      c.run = earned;
      c.screen = 'pitstop';
      c.state.phase = 'title';
      c.publish();
    }, earnedTour(stops));
    await page.locator('.relic-card:enabled').first().click();
    await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
    const line = page.locator('.ticker .play-caption');
    await expect(line).toHaveText(words, { timeout: 1200 });
    await expect(page.locator('canvas')).toBeFocused({ timeout: 1200 });
    await expect(line).toBeInViewport({ ratio: 1 });
    const job = page.locator('.ticker .runway-goal');
    await expect(job).toHaveText('BOUNCE ×1');
    await expect(job).toBeInViewport({ ratio: 1 });
    const strip = page.locator('.ticker');
    const height = await strip.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(height).toBeGreaterThan(0);
    const inset = () =>
      page.evaluate(() => window.__hoof.renderer.captionInset);
    await expect.poll(inset).toBeCloseTo(height, 0);
    if (stops === 1 && info.project.name === 'chromium') {
      const x = await page.evaluate(() => window.__hoof.state.x);
      await page.waitForFunction(() => window.__hoof.state.time > 8);
      expect(await page.evaluate(() => window.__hoof.state.x)).toBe(x);
      await expect(job).toBeVisible();
    }
    await expect(page.locator('.ticker .route-rival')).toHaveCount(
      Number(stops === 2),
    );
    await page.keyboard.down('d');
    await waitForTakeoff(page);
    await page.keyboard.press('a');
    await page.keyboard.up('d');
    await page.waitForFunction(
      () => window.__hoof.state.phase === 'flight',
      undefined,
      { timeout: 7500 },
    );
    await expect(line).toBeHidden();
    await expect(job).toBeHidden();
    await expect.poll(inset).toBe(0);
    if (stops === 1 && info.project.name === 'phone-landscape') {
      await expect(line).toContainText('BOUNCE ×1', { timeout: 12000 });
      await page.locator('.action-pad.primary').tap();
      await expect(line).not.toContainText('BOUNCE ×1');
      expect(
        await page.evaluate(() => window.__hoof.state.wreck?.show?.bounces),
      ).toBe(1);
    }
    await page.evaluate(() => window.__hoof.home());
  }
  expect(errors).toEqual([]);
});

test('a paid punchline wraps with its points without pushing up the road', async ({
  page,
}, info) => {
  const errors = await course(page);
  await page.setViewportSize({ width: 320, height: 450 });
  await stage(page, false);
  const ticker = page.locator('.ticker');
  const heights = [];
  for (const line of [
    'I DO. I DID. I’M DEAD.',
    'SIX FOR A QUID. ONE FOR REVENGE. +1800',
  ]) {
    await page.evaluate((caption) => {
      const c = window.__hoof;
      if (!c.state.wreck) throw Error('Missing wreck');
      c.state.wreck = { ...c.state.wreck, caption };
      c.publish();
    }, line);
    const text = ticker.locator('.play-caption');
    await expect(text).toHaveText(line);
    await expect(text).toBeInViewport({ ratio: 1 });
    heights.push(
      await ticker.evaluate((el) => el.getBoundingClientRect().height),
    );
  }
  expect(heights[0]).toEqual(heights[1]);
  expect(
    await ticker.locator('.play-caption').evaluate((el) => {
      const line = el.firstChild;
      if (!line?.textContent) throw Error('Missing score');
      const r = document.createRange();
      r.setStart(line, line.textContent.indexOf('REVENGE'));
      r.setEnd(line, line.textContent.length);
      return r.getClientRects().length;
    }),
  ).toBe(1);
  if (info.project.name === 'phone')
    await page.screenshot({ path: info.outputPath('rider-joke.jpg') });
  expect(errors).toEqual([]);
});
