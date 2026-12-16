import { beginAttempt, newRun } from '../../lib/game/run';
import { earnedTour } from '../support/earned-tour';
import { expect, openArena, test, type Page } from './fixtures';

test.use({ preload: false });

function retirement(page: Page) {
  const trigger = page.getByRole('button', { name: 'New tour', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Retire this tour?' });
  return {
    trigger,
    dialog,
    keep: dialog.getByRole('button', { name: 'Keep tour', exact: true }),
    erase: dialog.getByRole('button', { name: 'Start over', exact: true }),
  };
}

async function savedStop(page: Page) {
  const errors = await openArena(page);
  await page.evaluate((run) => {
    const game = window.__hoof;
    game.persist(run);
    game.publish();
  }, earnedTour(17));
  return { ...retirement(page), errors };
}

test('Escape returns to New tour and the saved Grand Tour resumes after reloading', async ({
  page,
}) => {
  const { trigger, keep, erase, dialog, errors } = await savedStop(page);
  const before = await page.evaluate(() => JSON.stringify(window.__hoof.save));
  await trigger.focus();
  await page.keyboard.down('Enter');
  await expect(keep).toBeFocused();
  await expect(dialog).toContainText('Grand Tour');
  await expect(dialog).toContainText('17 of 18 cleared');
  await expect(dialog).toContainText(/153[,. ]?000 points/);
  await page.keyboard.press('Tab');
  await expect(erase).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(keep).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => JSON.stringify(window.__hoof.save))).toBe(
    before,
  );
  await page.reload();
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.getByRole('button', { name: /^RESUME TOUR/ }).click();
  await expect(page.locator('.pitstop')).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.run?.score)).toBe(153000);
  expect(errors).toEqual([]);
});

test('both retirement choices stay reachable above mobile bars and cancel preserves every perk', async ({
  page,
}) => {
  const { trigger, dialog, keep, erase, errors } = await savedStop(page);
  const before = await page.evaluate(() => window.__hoof.save.run);
  for (const [width, height] of [
    [320, 450],
    [320, 568],
    [568, 215],
    [667, 270],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('main').evaluate((root) => {
      root.scrollTop = root.scrollHeight;
    });
    const initial = await trigger.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await trigger.click();
    const choices = dialog.getByRole('button');
    await expect(choices).toHaveCount(2);
    const twice = await erase.evaluate(
      (button, point) =>
        button.contains(document.elementFromPoint(point.x, point.y)),
      initial,
    );
    expect(twice, 'a second tap on New tour must never confirm').toBe(false);
    const hits = await choices.evaluateAll((buttons) =>
      buttons.map((button) => {
        const b = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          b.left + b.width / 2,
          b.top + b.height / 2,
        );
        return {
          label: button.textContent,
          hit: button.contains(hit),
          height: b.height,
          top: b.top,
          bottom: b.bottom,
        };
      }),
    );
    for (const hit of hits) {
      const label = width + 'px ' + hit.label;
      expect(hit.height, label).toBeGreaterThanOrEqual(40);
      expect(hit.top, label).toBeGreaterThanOrEqual(0);
      expect(hit.bottom, label).toBeLessThanOrEqual(height);
      expect(hit.hit, label).toBe(true);
    }
    await keep.click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.__hoof.save.run)).toEqual(before);
  }
  expect(errors).toEqual([]);
});

test('only Start over replaces the saved tour and a fresh briefing never nags', async ({
  page,
}) => {
  const { trigger, dialog, erase, errors } = await savedStop(page);
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.__hoof.publish());
  await erase.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('group', { name: 'Tour length' })).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => window.__hoof?.ready);
  await expect(
    page.getByRole('button', { name: /^RESUME TOUR/ }),
  ).toContainText('Event 1 / 9');
  await trigger.click();
  await expect(page.locator('.route-card')).toHaveCount(2);
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a retirement slip cannot discard a different tour after a late refresh', async ({
  page,
}) => {
  const { trigger, dialog, erase, keep } = await savedStop(page);
  await trigger.click();
  await expect(erase).toBeEnabled();
  await page.evaluate(
    (run) => {
      const game = window.__hoof;
      game.persist(run);
      game.publish();
    },
    earnedTour(4, 'classic'),
  );
  await expect(erase).toBeDisabled();
  await expect(dialog).toContainText('tour changed');
  await keep.click();
  await expect(
    page.getByRole('button', { name: /^RESUME TOUR/ }),
  ).toContainText('Event 4 / 9');
});

test('starting a local tour leaves the saved Daily and linked target untouched', async ({
  page,
}) => {
  await openArena(page);
  const friend = newRun('tour', 301);
  friend.target = 0;
  beginAttempt(friend);
  const daily = newRun('daily', undefined, true, '2026-12-15');
  await page.evaluate(
    ({ daily, friend }) => {
      const game = window.__hoof;
      game.persist(daily);
      game.persist(friend);
      game.publish();
    },
    { daily, friend },
  );
  await page.getByRole('button', { name: 'PLAY TOUR' }).click();
  await expect(page.locator('.route-card')).toHaveCount(2);
  const saved = await page.evaluate(() => window.__hoof.save);
  expect(saved.parked?.dailyDate).toBe('2026-12-15');
  expect(saved.linked?.target).toBe(0);
});
