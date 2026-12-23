import { expect, test } from './fixtures';
import { course, scoreWithoutSpins } from './result-field';

test('Quick Play shows the judges above both replay choices without a swipe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { errors } = await scoreWithoutSpins(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    if (!c.run) throw Error('Missing course');
    c.run = { ...c.run, mode: 'quick', stage: 0, status: 'won' };
    c.newGear = ['piano', 'acrobat'];
    c.newStamps = ['farm:flight', 'farm:crash'];
    c.publish();
    await document.fonts.ready;
  });
  await expect(page.locator('.quick-options')).toBeVisible();
  for (const [width, height] of [
    [390, 844],
    [360, 640],
    [375, 667],
    [430, 745],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.routine-summary')).toBeInViewport({
      ratio: 0.99,
    });
    await expect(page.locator('.quick-options')).toBeInViewport({
      ratio: 0.99,
    });
    const figure = await page.locator('.curtain-art').boundingBox();
    expect(figure?.width).toBeGreaterThanOrEqual(68);
  }
  expect(errors).toEqual([]);
});

test('results keep touch links clear with a fresh stamp beside Replay', async ({
  page,
}) => {
  const errors = await course(page);
  for (const [width, height] of [
    [320, 450],
    [375, 667],
    [510, 579],
    [550, 550],
    [568, 320],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (width === 510) {
      await page.evaluate(() => {
        const c = window.__hoof;
        c.newStamps = ['farm:flight', 'farm:crash'];
        c.publish();
      });
      await expect(page.locator('.mail-receipt')).toContainText('+2 stamps');
    }
    const buttons = page.locator('.result-links button');
    await expect(buttons).toHaveCount(3);
    for (const button of await buttons.all()) {
      const size = await button.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return {
          tap: b.height,
          extra: el.scrollWidth - el.clientWidth,
          hit: el.contains(
            document.elementFromPoint(
              b.left + b.width / 2,
              b.top + b.height / 2,
            ),
          ),
        };
      });
      const label = width + '×' + height + ' ' + (await button.innerText());
      expect.soft(size.extra, label).toBeLessThanOrEqual(1);
      expect.soft(size.tap, label).toBeGreaterThanOrEqual(38);
      expect.soft(size.hit, label).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
