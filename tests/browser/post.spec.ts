import { expect, openArena, test } from './fixtures';
import { WORLDS } from '../../lib/game/content';

test('missing stamps give specific tasks and practice launches the selected course', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.getByRole('button', { name: /^Scrapbook/ }).click();
  await page.getByRole('button', { name: /Stamp book.*0\/36/ }).click();
  const book = page.getByRole('dialog', { name: 'Stamp book' });
  await expect(
    book.getByRole('button', { name: 'Flight, Grade A eggs, missing' }),
  ).toHaveAttribute('aria-pressed', 'true');
  const world = book.getByLabel('Choose stamp world');
  await expect(world.locator('option')).toHaveCount(WORLDS.length);
  await book.getByRole('button', { name: 'Previous world' }).click();
  await expect(world).toHaveValue('clock');
  await book.getByRole('button', { name: 'Next world' }).click();
  await expect(world).toHaveValue('farm');
  await world.selectOption('office');
  await book.getByRole('button', { name: /^Boss,/ }).click();
  await expect(book.getByText(/Do both in the same/)).toBeVisible();
  await expect(book.getByText('0/3 stamps')).toBeVisible();
  await book.getByRole('button', { name: 'Play here' }).click();
  await page.waitForFunction(
    () =>
      window.__hoof?.screen === 'game' &&
      window.__hoof.state.world === 'office',
  );
  await expect(book).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('results open both new illustrated letters, with a safe return to the same scorecard', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const path = '/lib/game/run.ts';
    const { newRun } = await import(path);
    c.run = { ...newRun('quick'), status: 'won', world: 'farm' };
    c.newStamps = ['farm:flight', 'farm:crash'];
    c.save.stamps = ['candy:crash', ...c.newStamps];
    Object.assign(c.state, {
      world: 'farm',
      phase: 'results',
      launched: true,
      failed: false,
      distance: 1230,
      havoc: 3200,
    });
    c.screen = 'results';
    c.publish();
  });
  const open = page.getByRole('button', { name: 'Stamp book, 2 new' });
  await open.click();
  const book = page.getByRole('dialog', { name: 'Stamp book' });
  await expect(book.getByText(/father’s eye/)).toBeVisible();
  await book.getByRole('button', { name: 'Crash, Free range, new' }).click();
  await expect(book.getByText(/took a taxi/)).toBeVisible();
  await expect(book.getByText('0/3 boss stamps')).toBeVisible();
  await expect(book.getByRole('button', { name: 'Play here' })).toHaveCount(0);
  await book.getByRole('button', { name: /Scrapbook/ }).click();
  await page.getByRole('button', { name: /Stamp book.*3\/36/ }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(open).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'AGAIN', exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
