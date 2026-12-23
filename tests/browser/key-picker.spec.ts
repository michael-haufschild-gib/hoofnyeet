import { expect, openArena, test, type Page } from './fixtures';

test.use({ preload: false });

const STOCK = ['← / A', '↑ / W', '→ / D'];

async function openKeys(page: Page) {
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  const deck = page.locator('#key-deck');
  const cards = page.locator('.remap-buttons');
  const middle = cards.getByRole('button', { name: /change yeet/i });
  const caps = cards.locator('kbd');
  const reset = page.getByRole('button', { name: 'Reset keys' });
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(middle).toBeVisible();
  return { deck, caps, middle, reset, undo };
}

test('a touch layout remaps all three, previews swaps and can undo each change', async ({
  page,
}) => {
  const errors = await openArena(page);
  const { deck, middle, caps, undo, reset } = await openKeys(page);
  await expect(caps).toHaveText(STOCK);
  await middle.click();
  await expect(
    deck.getByRole('group', { name: 'Keys for Yeet' }),
  ).toBeVisible();
  await deck.getByRole('button', { name: 'Left, Jump' }).click();
  await expect(deck).toContainText('Jump uses ←');
  await expect(caps).toHaveText(STOCK);
  await deck.getByRole('button', { name: 'Swap keys' }).click();
  await expect(caps).toHaveText(['↑', '←', '→ / D']);
  await expect(middle).toBeFocused();
  await undo.click();
  await expect(caps).toHaveText(STOCK);
  await middle.click();
  await deck.getByRole('button', { name: 'D, Run' }).click();
  await expect(deck).toContainText('Run keeps →');
  await deck.getByRole('button', { name: 'Use D' }).click();
  await expect(caps).toHaveText(['← / A', 'D', '→']);
  await page.getByRole('button', { name: 'Use J I L layout' }).click();
  await expect(caps).toHaveText(['J', 'I', 'L']);
  await page.getByRole('button', { name: 'Use 1 2 3 layout' }).click();
  await expect(caps).toHaveText(['1', '2', '3']);
  await undo.click();
  await expect(caps).toHaveText(['J', 'I', 'L']);
  await reset.click();
  await expect(caps).toHaveText(STOCK);
  await undo.click();
  await expect(caps).toHaveText(['J', 'I', 'L']);
  expect(errors).toEqual([]);
});

test('hardware confirmation saves once, returns focus and survives reload alongside comfort options', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Hardware keyboard');
  await openArena(page);
  const { deck, middle, caps, reset } = await openKeys(page);
  await middle.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(deck.getByRole('button', { name: 'Swap keys' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(caps).toHaveText(['← / A', '→', '↑']);
  await expect(deck).toHaveCount(0);
  await expect(middle).toBeFocused();
  await reset.click();
  await middle.click();
  await page.keyboard.press('Shift+B');
  await expect(deck).toContainText('Press a key');
  await page.keyboard.press('q');
  await expect(caps).toHaveText(['← / A', 'Q', '→ / D']);
  const comfort = ['Reduced motion', 'Gentle mode'];
  for (const name of comfort) {
    const setting = page.getByRole('switch', { name });
    if ((await setting.getAttribute('aria-checked')) !== 'true')
      await setting.click();
    await expect(setting).toHaveAttribute('aria-checked', 'true');
  }
  await page.reload();
  await openKeys(page);
  await expect(caps).toHaveText(['← / A', 'Q', '→ / D']);
  for (const name of comfort)
    await expect(page.getByRole('switch', { name })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  await reset.click();
  await expect(caps).toHaveText(STOCK);
  await page.reload();
  await openKeys(page);
  await expect(caps).toHaveText(STOCK);
});

test('both YEET defaults in use on an old map stay on the original actions', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'hoof-and-yeet:v2',
      JSON.stringify({
        version: 2,
        bindingRevision: 2,
        controlsSeen: true,
        primaryKey: 'ArrowUp',
        secondaryKey: 'KeyW',
      }),
    );
  });
  await openArena(page);
  const { caps, middle, deck } = await openKeys(page);
  await expect(caps).toHaveText(['↑', 'Space', 'W']);
  await middle.click();
  await deck.getByRole('button', { name: 'Up, Jump' }).click();
  await expect(deck).toContainText('Jump uses ↑');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(caps).toHaveText(['↑', 'Space', 'W']);
});

async function clippedControls(page: Page) {
  return page.locator('.key-picker button:visible').evaluateAll((buttons) => {
    const issues: string[] = [];
    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      const outside =
        box.left < -1 ||
        box.top < -1 ||
        box.right > innerWidth + 1 ||
        box.bottom > innerHeight + 1;
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      if (
        outside ||
        !button.contains(hit) ||
        box.width < 29 ||
        box.height < 29
      ) {
        issues.push(
          (button.getAttribute('aria-label') ?? button.textContent) +
            ' at ' +
            [box.x, box.y, box.width, box.height].map(Math.round).join(','),
        );
      }
    }
    return issues;
  });
}

test('the complete touch keyboard and conflict choice fit a short phone in both orientations', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('phone'), 'Narrow touch layouts');
  const landscape = info.project.name === 'phone-landscape';
  const sizes = landscape
    ? ([
        [568, 320],
        [844, 390],
      ] as const)
    : ([
        [320, 568],
        [390, 844],
      ] as const);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openArena(page);
  const { middle, deck, caps, reset } = await openKeys(page);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await middle.tap();
    await expect(deck.locator('.key-grid button')).toHaveCount(41);
    await deck.getByRole('button', { name: 'Right, Run' }).tap();
    await expect(deck).toContainText('Swap with Yeet');
    await expect.poll(() => clippedControls(page)).toEqual([]);
    await deck.getByRole('button', { name: '0', exact: true }).tap();
    await expect(caps).toHaveText(['← / A', '0', '→ / D']);
    await reset.tap();
    await expect(caps).toHaveText(STOCK);
  }
});
