import { expect, openArena, test, type Page } from './fixtures';
import { bosses, outing } from '../support/stamp-books';
import { WORLDS } from '../../lib/game/content';

test('missing stamps give specific tasks and practice launches the selected course', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.getByRole('button', { name: /^Scrapbook/ }).click();
  const link = page.getByRole('button', { name: /Stamp book.*0\/54/ });
  await expect(link).toContainText('0/4 hats');
  await link.click();
  const book = page.getByRole('dialog', { name: 'Stamp book' });
  await expect(
    book.getByRole('button', { name: 'Flight, Grade A eggs, missing' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(book.getByText(/clear event 1 here/)).toBeVisible();
  const world = book.getByLabel('Choose stamp world');
  await expect(world.locator('option')).toHaveCount(WORLDS.length);
  await book.getByRole('button', { name: 'Previous world' }).click();
  await expect(world).toHaveValue('uranus');
  await book.getByRole('button', { name: 'Next world' }).click();
  await expect(world).toHaveValue('farm');
  await world.selectOption('office');
  await book.getByRole('button', { name: /^Boss,/ }).click();
  await expect(book.getByText(/Do both in the same/)).toBeVisible();
  await expect(book.getByText(/Tour or Daily boss/)).toBeVisible();
  await expect(book.getByText(/Quick and Free play/)).toBeVisible();
  await expect(book.getByText(/COIL.*POGO/)).toBeVisible();
  await expect(book.getByText(/Next hat · Head of State/)).toBeInViewport();
  await expect(book.getByText('0/3 stamps')).toBeVisible();
  const practice = book.getByRole('button', { name: 'Practise both' });
  await expect(practice).toBeInViewport({ ratio: 1 });
  await practice.click();
  await page.waitForFunction(
    () =>
      window.__hoof?.screen === 'game' &&
      window.__hoof.state.world === 'office' &&
      window.__hoof.state.ability === 'spring' &&
      window.__hoof.run?.mode === 'quick',
  );
  await expect(book).toHaveCount(0);
  expect(errors).toEqual([]);
});

async function collect(page: Page, boss: boolean) {
  const { run, s } = outing('farm', boss ? 'boss' : 'flight', !boss);
  run.ability = 'honk';
  s.ability = 'honk';
  await page.evaluate(
    async ({ run, s }) => {
      const c = window.__hoof;
      c.setExporting(true);
      c.save.stamps =
        run.mode === 'quick' ? ['candy:crash'] : ['candy:boss', 'reef:boss'];
      c.run = run;
      c.state = s;
      c.screen = 'game';
      const path = '/lib/game/session/session-progress.ts';
      const {
        completeRound,
      }: typeof import('../../lib/game/session/session-progress') =
        await import(path);
      completeRound(c);
      c.publish();
    },
    { run, s },
  );
}

test('results open both new illustrated letters, with a safe return to the same scorecard', async ({
  page,
}) => {
  const errors = await openArena(page);
  await collect(page, false);
  const open = page.getByRole('button', { name: 'Stamp book, 2 new' });
  await expect(open).toHaveText('+2 stamps');
  await open.click();
  const book = page.getByRole('dialog', { name: 'Stamp book' });
  await expect(book.getByText(/father’s eye/)).toBeVisible();
  await book.getByRole('button', { name: 'Crash, Free range, new' }).click();
  await expect(book.getByText(/took a taxi/)).toBeVisible();
  await expect(book.getByText(/clear event 2 here/)).toBeVisible();
  await expect(book.getByText(/EGG ROLL.*FLOCK/)).toBeVisible();
  await expect(book.getByText(/Won Head of State/)).toBeInViewport();
  await expect(book.getByText(/Next hat · Fish tank/)).toBeInViewport();
  await expect(book.getByText('0/3 boss stamps')).toBeVisible();
  await expect(book.getByText('1/4 hats')).toBeVisible();
  await expect(book.getByRole('button', { name: 'Play here' })).toHaveCount(0);
  await book.getByRole('button', { name: /Scrapbook/ }).click();
  const link = page.getByRole('button', { name: /Stamp book.*3\/54/ });
  await expect(link).toContainText('1/4 hats');
  await link.click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(open).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'AGAIN', exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('the third unique boss can mail both hats at once', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 450 });
  const errors = await openArena(page);
  await collect(page, true);
  const open = page.getByRole('button', { name: 'Stamp book, 1 new' });
  await expect(open).toHaveText('+1 stamp');
  await open.press('Enter');
  const book = page.getByRole('dialog', { name: 'Stamp book' });
  await expect(
    book.getByText(/Won Head of State \+ Fish tank!/),
  ).toBeInViewport();
  await expect(book.getByText(/Next hat · Second opinion/)).toBeInViewport();
  await expect(book.getByText('3/6 boss stamps · one per world')).toBeVisible();
  await expect(book.getByText('2/4 hats')).toBeVisible();
  expect(errors).toEqual([]);
});

test('only different worlds advance boss hats and a full set needs no more stamps', async ({
  page,
}) => {
  const errors = await openArena(page);
  for (const count of [6, 12]) {
    await page.evaluate(
      async (stamps) => {
        const c = window.__hoof;
        const path = '/lib/game/catalogue/mastery.ts';
        const {
          syncStampHats,
        }: typeof import('../../lib/game/catalogue/mastery') = await import(
          path
        );
        c.save.stamps = stamps;
        syncStampHats(c.save);
        c.publish();
      },
      bosses.slice(0, count),
    );
    await page.getByRole('button', { name: /^Scrapbook/ }).press('Enter');
    const link = page.getByRole('button', { name: /^Stamp book/ });
    const hats = count === 6 ? '3/4 hats' : '4/4 hats';
    await expect(link).toContainText(hats);
    await link.press('Enter');
    const book = page.getByRole('dialog', { name: 'Stamp book' });
    await expect(book.getByText(hats)).toBeInViewport();
    if (count === 6) {
      await expect(
        book.getByText(/Next hat · Horse of the Apocalypse/),
      ).toBeInViewport();
      await expect(book.getByText('6/12 boss stamps')).toBeVisible();
      await book.getByRole('button', { name: 'Next world' }).press('Enter');
      await expect(
        book.getByRole('button', { name: /^Boss,.*missing/ }),
      ).toHaveAttribute('aria-pressed', 'true');
    } else {
      await expect(book.getByText(/Next hat/)).toHaveCount(0);
      await expect(book.getByText(/All hats delivered/)).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(book).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
