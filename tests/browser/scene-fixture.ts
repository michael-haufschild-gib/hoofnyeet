import { expect, type Page } from './fixtures';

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

/** At handoff, every required texture has reached the GPU. The flying
 * teeth can already play with the trampoline plates. Verify the optional
 * sheet really arrives and clears any timeout left by an earlier attempt. */
export async function expectCourseTextures(page: Page, cast: string[] = []) {
  const queued = await page.evaluate(() =>
    window.__hoof.renderer.app.renderer.prepare
      .getQueue()
      .map((entry) =>
        'label' in entry && entry.label
          ? new URL(entry.label, document.baseURI).pathname
          : 'unlabelled',
      ),
  );
  // CompanyArt has three parallel upload lanes. The independent teeth
  // sheet can reach the queue on the exact same frame as all three.
  const company = queued.filter((url) => url !== '/arcade/giggle-guts.webp');
  expect(company.filter((url) => !cast.includes(url))).toEqual([]);
  expect(company.length).toBeLessThanOrEqual(3);
  expect(new Set(queued).size).toBe(queued.length);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const r = window.__hoof.renderer;
        return {
          pending: r.app.renderer.prepare.getQueue().length,
          guest: !!r.deluge?.balcony.stock.art['rattle-2'],
          failed: r.special.standIns.waiting.has('/arcade/giggle-guts.webp'),
        };
      }),
    )
    .toEqual({ pending: 0, guest: true, failed: false });
}
