import { expect, openArena, test, type Page } from './fixtures';
import { quickCountdown } from './inputs';

async function begin(page: Page, assisted = true) {
  await openArena(page);
  await page.evaluate((enabled) => {
    window.__hoof.setPreference('assisted', enabled);
  }, assisted);
  await quickCountdown(page);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
}

async function centre(page: Page, target: string) {
  const box = await page.locator(target).boundingBox();
  if (!box) throw new Error(`Missing input target ${target}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('right click jumps while the assisted left mouse button stays down on either surface', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Requires a physical mouse');
  for (const target of ['canvas', '.action-pad.primary']) {
    await begin(page);
    const point = await centre(page, target);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.waitForFunction(() => window.__hoof.state.taps >= 3);
    await page.mouse.down({ button: 'right' });
    await page.waitForFunction(() =>
      window.__hoof.recordedEvents.some((e) => e.kind === 'jump'),
    );
    expect(await page.evaluate(() => window.__hoof.state.phase)).toBe(
      'approach',
    );
    await page.mouse.up({ button: 'left' });
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...window.__hoof.held].some((key) => key.endsWith('-primary')),
        ),
      )
      .toBe(false);
    await page.mouse.up({ button: 'right' });
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([]);
  }
});

test('the Run button ignores a middle click and reserves right click for Jump', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Requires a physical mouse');
  await begin(page, false);
  const { x, y } = await centre(page, '.action-pad.primary');
  await page.mouse.click(x, y, { button: 'middle' });
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
  await page.mouse.click(x, y, { button: 'right' });
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('approach');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
});

test('a capture request ignored by the device gives one tap without leaving assisted Run stuck', async ({
  page,
}) => {
  await begin(page);
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('Missing field');
    canvas.setPointerCapture = () => {};
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerType: 'touch',
        pointerId: 17,
        button: 0,
        buttons: 1,
        clientX: canvas.getBoundingClientRect().left + 10,
      }),
    );
    return { taps: window.__hoof.state.taps, held: [...window.__hoof.held] };
  });
  expect(result).toEqual({ taps: 1, held: [] });
});

test('holding Escape cannot dismiss Pause and a bound P remains reserved for Run', async ({
  page,
}) => {
  await openArena(page);
  await page.evaluate(() =>
    window.__hoof.setPreference('secondaryKey', 'KeyP'),
  );
  await quickCountdown(page);
  await page.keyboard.down('Escape');
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeFocused();
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('p');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(resume).toHaveCount(0);
  await page.keyboard.down('p');
  await page.waitForFunction(() => window.__hoof.state.taps >= 3);
  await page.keyboard.up('p');
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('runup');
});

test('keyboard activation of Pause waits for a fresh Enter before accepting Resume', async ({
  page,
}) => {
  await openArena(page);
  await quickCountdown(page);
  await page.getByRole('button', { name: 'Pause game' }).focus();
  await page.keyboard.down('Enter');
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(resume).toHaveCount(0);
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(false);
});

test('field shortcuts still work after tabbing onto the live controls', async ({
  page,
}) => {
  await begin(page);
  const pause = page.getByRole('button', { name: 'Pause game' });
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await page.locator('canvas').focus();
  await page.keyboard.press('Tab');
  await expect(pause).toBeFocused();
  await page.keyboard.press('p');
  await expect(resume).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(resume).toHaveCount(0);
  const run = page.locator('.action-pad.primary');
  await run.focus();
  await page.keyboard.press('d');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(resume).toHaveCount(0);
  await page.locator('.action-pad.secondary').focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  await run.focus();
  await page.keyboard.press('d');
  await page.waitForFunction(() => window.__hoof.state.flips > 0);
});
