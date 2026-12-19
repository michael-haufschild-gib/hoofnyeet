import { test, expect } from './fixtures';
import { COMPANY } from '../../lib/game/catalogue/encores/company';
import props from '../../lib/game/art/prop-frames.json' with { type: 'json' };

test.use({ preload: false });
const sheet = Object.entries(props).find(([, frames]) => 'heart' in frames);
if (!sheet) throw new Error('Missing heart from course sheets');
const heart = 'arcade/' + sheet[0] + '.webp';
const stretch = 'audio/tissue-stretch.mp3';

test('a cold course waits for both illustrations and decoded sound before spending an attempt', async ({
  page,
}) => {
  const image = Promise.withResolvers<void>();
  const sound = Promise.withResolvers<void>();
  const cast = Promise.withResolvers<void>();
  const mix = Promise.withResolvers<void>();
  await page.route('**/' + heart, async (route) => {
    cast.resolve();
    await image.promise;
    await route.continue();
  });
  await page.route('**/' + stretch, async (route) => {
    mix.resolve();
    await sound.promise;
    await route.continue();
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(
    page.getByText('Preparing course', { exact: true }),
  ).toBeVisible();
  await Promise.all([cast.promise, mix.promise]);
  expect(
    await page.evaluate(() => ({
      phase: window.__hoof.state.phase,
      attempt: window.__hoof.run?.attempt,
      ready: window.__hoof.ready,
    })),
  ).toEqual({ phase: 'title', attempt: 0, ready: false });
  await expect(
    page.getByRole('button', { name: 'Back', exact: true }),
  ).toBeEnabled();
  const decoded = page.waitForResponse('**/' + heart);
  image.resolve();
  await (await decoded).finished();
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(0);
  sound.resolve();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  await expect(
    page.getByText('Preparing course', { exact: true }),
  ).not.toBeVisible();
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(1);
  // Only optional artwork may start streaming after the first playable
  // frame. A mandatory texture still in Pixi's queue is a cold-start bug.
  const queued = await page.evaluate(() =>
    window.__hoof.renderer.app.renderer.prepare
      .getQueue()
      .map((entry) =>
        'label' in entry && entry.label
          ? new URL(entry.label, document.baseURI).pathname
          : 'unlabelled',
      ),
  );
  const sheets = Object.keys(COMPANY).map(
    (name) => '/arcade/' + name + '.webp',
  );
  expect(queued.filter((url) => !sheets.includes(url))).toEqual([]);
  expect(queued.length).toBeLessThanOrEqual(3);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__hoof.renderer.app.renderer.prepare.getQueue().length,
      ),
    )
    .toBe(0);
});

for (const asset of [heart, stretch]) {
  test(`a failed ${asset} retries without reloading or consuming insurance`, async ({
    page,
  }) => {
    let requests = 0;
    await page.route(`**/${asset}`, async (route) => {
      requests++;
      if (requests === 1)
        await route.fulfill({ status: 503, body: 'temporary failure' });
      else await route.continue();
    });
    await page.goto('/');
    await page.waitForFunction(() => window.__hoof?.ready);
    await page.getByRole('button', { name: 'Quick play', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    const before = await page.evaluate(() => ({
      attempt: window.__hoof.run?.attempt,
      insurance: window.__hoof.run?.insurance,
      seed: window.__hoof.run?.seed,
    }));
    expect(before.attempt).toBe(0);
    await page.getByRole('button', { name: 'TRY AGAIN', exact: true }).click();
    await page.waitForFunction(() => window.__hoof.screen === 'game');
    expect(
      await page.evaluate(() => ({
        attempt: window.__hoof.run?.attempt,
        insurance: window.__hoof.run?.insurance,
        seed: window.__hoof.run?.seed,
      })),
    ).toEqual({ ...before, attempt: 1 });
    expect(requests).toBe(2);
    await expect(page.getByRole('alert')).not.toBeVisible();
  });
}
