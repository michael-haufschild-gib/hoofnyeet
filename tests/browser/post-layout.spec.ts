import { postscript } from '../../app/post/letters';
import { stampById, type StampId } from '../../lib/game/catalogue/mastery';
import { CATASTROPHES } from '../../lib/game/catalogue/catastrophes';
import { WORLDS } from '../../lib/game/content';
import { stamps } from '../support/stamp-books';
import { expect, openArena, test, type Page } from './fixtures';

test.use({ preload: false, reducedMotion: 'reduce' });

test('the latest incident opens first and all 96 punchlines fit four at a time', async ({
  page,
}, info) => {
  if (info.project.name === 'phone')
    await page.setViewportSize({ width: 320, height: 568 });
  const errors = await openArena(page);
  await page.evaluate(
    (records) => {
      const c = window.__hoof;
      c.save.discoveries = records;
      c.publish();
    },
    WORLDS.flatMap(({ id, disasters }) =>
      disasters.map((_, i) => id + ':' + i),
    ),
  );
  await page.getByRole('button', { name: /^Scrapbook/ }).click();
  const files = page.getByRole('region', { name: 'Disasters · 96/96' });
  const picker = files.getByLabel('Choose discovery world');
  await expect(picker).toHaveValue('nebula');
  await expect(picker.locator('option')).toHaveCount(24);
  await files.getByRole('button', { name: 'Next world' }).click();
  await expect(picker).toHaveValue('farm');
  await files.getByRole('button', { name: 'Previous world' }).click();
  await expect(picker).toHaveValue('nebula');
  for (const { id, disasters } of WORLDS) {
    await picker.selectOption(id);
    const card = files.locator('.landing-card');
    await expect(card.locator('b')).toHaveText([...disasters]);
    await expect(card.locator('small')).toHaveText(
      CATASTROPHES[id].map((c) => c.punchline),
    );
    // WebKit can defer assigning lazy sources until the layout pass.
    await expect
      .poll(
        () =>
          card
            .locator('img')
            .evaluateAll(
              (images) =>
                images.filter(
                  (img) =>
                    img instanceof HTMLImageElement &&
                    img.complete &&
                    img.naturalWidth > 0,
                ).length,
            ),
        { intervals: [25, 60, 120] },
      )
      .toBe(8);
    const overflow = await card.evaluateAll((cards) =>
      cards
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent),
    );
    expect(overflow, id).toEqual([]);
  }
  expect(errors).toEqual([]);
});

async function openBook(page: Page, earned: boolean) {
  await page.evaluate(
    (collection) => {
      const c = window.__hoof;
      c.save.stamps = collection;
      c.publish();
    },
    earned ? stamps : [],
  );
  await page.getByRole('button', { name: /^Scrapbook/ }).click();
  await page.getByRole('button', { name: /^Stamp book/ }).click();
  await expect(page.locator('.mail-bottom b')).toHaveText(
    earned ? '72/72' : '0/72',
  );
  await page.evaluate(() => document.fonts.ready);
}

async function examine(page: Page, id: StampId) {
  const { world, kind } = stampById(id);
  return page.locator('.mail-book').evaluate(
    async (book, choice) => {
      const select = book.querySelector('select')!;
      if (select.value !== choice.world) {
        select.value = choice.world;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const button = book.querySelector<HTMLButtonElement>(
        '.mail-stamp[data-kind=' + choice.kind + ']',
      )!;
      button.click();
      await Promise.resolve();
      const art = button.querySelector('img')!;
      await art.decode();
      const box = book.closest('.dialog-body')!.getBoundingClientRect();
      const outside = Array.from(
        book.querySelectorAll(
          '.mail-note, .mail-guide, .mail-prize, .mail-address, button',
        ),
      ).filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left < box.left ||
          r.right > box.right ||
          r.top < box.top ||
          r.bottom > box.bottom
        );
      });
      return {
        title: book.querySelector('h3')!.textContent,
        task: book.querySelector('.mail-note strong')!.textContent,
        letter: book.querySelector('blockquote')?.textContent,
        selected: button.getAttribute('aria-pressed'),
        art: art.getAttribute('src'),
        outside: outside.map((el) => el.className),
      };
    },
    { world, kind },
  );
}

test('all 72 missing lessons and unlocked letters display the correct sheet, task and fully visible controls', async ({
  page,
}, info) => {
  if (info.project.name === 'phone')
    await page.setViewportSize({ width: 320, height: 568 });
  if (info.project.name === 'phone-landscape')
    await page.setViewportSize({ width: 568, height: 320 });
  const errors = await openArena(page);
  for (const earned of [false, true]) {
    await openBook(page, earned);
    for (const id of stamps) {
      const card = stampById(id);
      const received = await examine(page, id);
      expect.soft(received, id + (earned ? ' earned' : ' missing')).toEqual({
        title: card.title,
        task: card.task,
        letter: earned ? '“' + postscript(card) + '”' : undefined,
        selected: 'true',
        art: '/arcade/post/' + card.world + '.webp',
        outside: [],
      });
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
