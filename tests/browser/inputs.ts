import { runwayKeys } from '../../lib/game/session/bindings';
import { expect, type Page } from './fixtures';

/** Start an unmodified quick run and yield before the starting gun. */
export async function quickCountdown(page: Page) {
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'countdown');
}

/** Holding a key must start the horse moving without another keydown. */
export async function expectGallop(page: Page, taps: number) {
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.taps), {
      timeout: 1900,
    })
    .toBeGreaterThanOrEqual(taps);
}

/** Resolve the fixed control locations before play; deliver real device taps promptly. */
export async function nativeActions(page: Page, touch = false, mouse = false) {
  const pads = touch
    ? await Promise.all(
        [0, 1].map(async (slot) => {
          const box = await page.locator('.action-pad').nth(slot).boundingBox();
          if (!box) throw new Error('Control outside viewport');
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }),
      )
    : null;
  return async (action: 'primary' | 'secondary') => {
    const state = await page.evaluate(() => {
      const { phase, launchSpan } = window.__hoof.state;
      return { phase, launchSpan };
    });
    const left = (action === 'primary') !== runwayKeys(state);
    if (pads) {
      const point = pads[left ? 0 : 1];
      if (!point) throw new Error('Missing ' + action + ' control');
      await page.touchscreen.tap(point.x, point.y);
    } else if (mouse) {
      await page.mouse.click(170, 220, { button: left ? 'left' : 'right' });
    } else {
      await page.keyboard.press(left ? 'ArrowLeft' : 'ArrowRight');
    }
  };
}

/** Resume through the pause menu and check that the simulation advances. */
export async function resumePlay(page: Page, frozenTime: number) {
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.time))
    .toBeGreaterThan(frozenTime);
}

/** Home is in the pause menu during play, keeping the active screen quiet. */
export async function returnHome(page: Page) {
  const brand = page.getByRole('button', { name: 'Hoof and Yeet home' });
  if (await brand.isVisible()) await brand.click();
  else {
    const home = page.getByRole('button', { name: 'Home', exact: true });
    if (!(await home.isVisible()))
      await page
        .getByRole('button', { name: 'Pause game', exact: true })
        .click();
    await home.click();
  }
}
