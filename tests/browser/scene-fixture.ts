import type { Page } from './fixtures';

/** Pause the live renderer before posing a test frame. The returned list
 * keeps collecting page and driver errors through the last readback. */
export async function openFrozenScene(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(() => window.__hoof.setExporting(true));
  return errors;
}
