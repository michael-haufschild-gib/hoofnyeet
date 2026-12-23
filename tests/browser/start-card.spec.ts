import { TRACK } from '../../lib/game/simulation';
import { expectGallop, nativeActions, waitForTakeoff } from './inputs';
import { test, expect, openArena, type Page } from './fixtures';

test.use({ preload: false, firstRun: true });

const card = (page: Page) =>
  page.getByRole('dialog', { name: 'First run. Then jump.' });
const quickPlay = (page: Page) =>
  page.getByRole('button', { name: 'Quick play', exact: true });

/** Hold the first course request until the test resolves or rejects it. */
async function delayCourse(page: Page) {
  const release = Promise.withResolvers<boolean>();
  const blocked = Promise.withResolvers<void>();
  let held = false;
  await page.route('**/art/sprites.json', async (route) => {
    if (held) return route.continue();
    held = true;
    blocked.resolve();
    if (await release.promise) await route.continue();
    else await route.fulfill({ status: 503, body: 'Flight delayed' });
  });
  const errors = await openArena(page);
  await quickPlay(page).click();
  await blocked.promise;
  const guide = card(page);
  const go = guide.getByRole('button', { name: 'LET’S GO' });
  await expect(go).toBeEnabled();
  return { errors, guide, go, release: release.resolve };
}

test('every quick play names RUN first and JUMP second, and the horse waits until that is done', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickPlay(page).click();
  const guide = card(page);
  const steps = guide.getByRole('listitem');
  await expect(steps).toHaveCount(2);
  await expect(steps.first()).toContainText('RUN');
  await expect(steps.first()).toContainText('Hold the right button');
  await expect(steps.last()).toContainText('JUMP');
  await expect(steps.last()).toContainText('Tap the left button');
  const touch = info.project.name.startsWith('phone');
  await expect(guide.locator('kbd').first()).toBeVisible({ visible: !touch });
  if (!touch) await expect(guide.locator('kbd')).toHaveText(['→ / D', '← / A']);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(400);
  expect(
    await page.evaluate(() => {
      const { phaseTime, taps } = window.__hoof.state;
      return { phaseTime, taps };
    }),
  ).toEqual({ phaseTime: 0, taps: 0 });
  await guide.getByRole('button', { name: 'LET’S GO' }).click();
  await expect(guide).toBeHidden();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__hoof.state.x)).toBe(TRACK.start);
  await expect(page.locator('.action-pad.primary')).toHaveClass(/hot/);
  const press = await nativeActions(page, touch);
  await press('run');
  await waitForTakeoff(page);
  await press('jump');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  expect(await page.evaluate(() => window.__hoof.state.failed)).toBe(false);
  await page.reload();
  await page.waitForFunction(() => window.__hoof?.ready);
  await quickPlay(page).click();
  await expect(guide).toBeVisible();
  expect(errors).toEqual([]);
});

test('holding RUN over the start card gallops off, and a rematch starts without it', async ({
  page,
}) => {
  const errors = await openArena(page);
  await quickPlay(page).click();
  await expect(card(page)).toBeVisible();
  await page.keyboard.down('d');
  await expectGallop(page, 2);
  await page.keyboard.up('d');
  await expect(card(page)).toHaveCount(0);
  await page.evaluate(() => window.__hoof.again());
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a player who has read enough can switch the start card off in the settings', async ({
  page,
}) => {
  await openArena(page);
  await page.getByRole('button', { name: /settings/i }).click();
  await page.getByRole('switch', { name: /controls before each run/i }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await quickPlay(page).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'countdown');
  await expect(card(page)).toHaveCount(0);
});

test('LET’S GO waits for a slow course, Back cancels it and a failed course asks again', async ({
  page,
}) => {
  const { errors, guide, go, release } = await delayCourse(page);
  await expect(
    guide.getByRole('progressbar', { name: 'Course assets' }),
  ).toBeVisible();
  await go.click();
  await expect(
    guide.getByRole('button', { name: /hold your horse/i }),
  ).toBeDisabled();
  await guide.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(guide).toBeHidden();
  await quickPlay(page).click();
  await go.click();
  release(false);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'TRY AGAIN' }).click();
  await expect(go).toBeEnabled();
  await go.click();
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.05);
  expect(errors).toEqual([]);
});

test('an interrupted wait for the course leaves the run paused until the player is back', async ({
  page,
}) => {
  const { errors, go, release } = await delayCourse(page);
  await go.click();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  release(true);
  await page.waitForFunction(
    () => window.__hoof.screen === 'game' && window.__hoof.ready,
  );
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.1);
  expect(errors).toEqual([]);
});

test('film, both steps and both buttons fit on every screen without scrolling', async ({
  page,
}) => {
  const errors = await openArena(page);
  await quickPlay(page).click();
  const guide = card(page);
  await expect(guide).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [568, 320],
    [667, 375],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          guide.evaluate((dialog) => {
            const parts = dialog.querySelectorAll(
              '.start-film, li, .start-pad, strong, p, button',
            );
            const outside = [...parts].filter((part) => {
              const box = part.getBoundingClientRect();
              return (
                box.left < 0 ||
                box.top < 0 ||
                box.right > innerWidth ||
                box.bottom > innerHeight ||
                (!part.matches('.start-film') &&
                  part.scrollWidth > part.clientWidth + 1 &&
                  part.clientWidth > 0)
              );
            });
            const small = [...dialog.querySelectorAll('button')].filter(
              (button) => button.getBoundingClientRect().height < 43.9,
            );
            return [...outside, ...small].map((part) => part.outerHTML);
          }),
        { message: width + ' × ' + height, timeout: 2500 },
      )
      .toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('a shared course from the tapping days says so and keeps its exact settings', async ({
  page,
}) => {
  await page.goto('/?v=7&mode=quick&seed=943&world=office&target=0');
  await page
    .getByRole('button', { name: 'Play Ministry of Horse Affairs' })
    .click();
  await expect(card(page)).toContainText('Mash the right button');
  await card(page).getByRole('button', { name: 'LET’S GO' }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  expect(await page.evaluate(() => window.__hoof.run)).toMatchObject({
    world: 'office',
    seed: 943,
    target: 0,
    attempt: 1,
  });
});
