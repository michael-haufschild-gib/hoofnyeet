import { expect, openArena, test, type Page } from './fixtures';

async function solveCase(page: Page) {
  const errors = await openArena(page);
  await expect(
    page.getByRole('button', { name: 'PLAY TOUR', exact: true }),
  ).toContainText('Who’s in the boot?');
  await page.evaluate(async () => {
    const c = window.__hoof;
    const runPath = '/lib/game/run.ts',
      casting = '/lib/game/acts/casting.ts',
      routine = '/lib/game/routine.ts',
      jury = '/lib/game/acts/jury.ts';
    const { newRun }: typeof import('../../lib/game/run') = await import(
      runPath
    );
    const { eventCast }: typeof import('../../lib/game/acts/casting') =
      await import(casting);
    const { newRoutine }: typeof import('../../lib/game/routine') =
      await import(routine);
    const { scoreJury }: typeof import('../../lib/game/acts/jury') =
      await import(jury);
    c.setExporting(true);
    c.run = newRun('tour', 19, false, undefined, 'standard', 'grand');
    c.run.stage = 17;
    c.run.status = 'won';
    c.run.score = 777369;
    c.run.attempt = 18;
    Object.assign(c.state, {
      bill: eventCast(c.run),
      contentVersion: 10,
      boss: true,
      world: 'moon',
      phase: 'results',
      launched: true,
      failed: false,
      reactive: true,
      flightDistance: 1821.8,
      distance: 2658.2,
      landing: 'accordion',
      style: 4905,
      havoc: 23525,
      bossHits: 3,
      routine: { ...newRoutine(), settled: true },
      outfit: { ponyId: 'buttercup', hat: 'helmet' },
      wreck: {
        time: 16,
        bodies: [],
        show: {
          calls: 3,
          bounces: 10,
          perfect: 10,
          waiting: [],
          bank: {
            untimed: true,
            state: 'banked',
            paid: 12000,
            turn: 10,
            pot: 0,
          },
        },
      },
    });
    scoreJury(c.state);
    c.newHats = ['disco'];
    c.newGear = ['wings', 'blackhole'];
    c.save.hats = ['helmet', ...c.newHats];
    c.screen = 'results';
    c.publish();
    await document.fonts.ready;
  });
  return errors;
}

async function hidden() {
  const selectors = [
    '.result-stamp',
    '.boot-headline',
    '.result-measure',
    '.result-distance',
    '.result-stats',
    '.unlock-note',
    '.gear-note',
    '.judge-card',
    '.judge-paddle b',
    '.judge-paddle span',
    '.routine-expand',
    '.result-main-actions button',
    '.result-links button',
  ];
  // Text hit boxes can extend beyond their visible line (especially a 90px
  // distance). Use actual clipping for ink, hit test interactive areas too.
  const all = selectors.flatMap((s) => [...document.querySelectorAll(s)]);
  const missing = selectors.filter((s) => !document.querySelector(s));
  if (missing.length) return missing;
  const observed = await new Promise<IntersectionObserverEntry[]>((resolve) => {
    const observer = new IntersectionObserver((entries) => {
      observer.disconnect();
      resolve(entries);
    });
    for (const node of all) observer.observe(node);
  });
  return observed
    .filter(({ target, intersectionRatio: ratio }) => {
      const b = target.getBoundingClientRect();
      if (!b.width || !b.height || ratio < 0.99) return true;
      const owner = target.closest('button');
      if (!owner) return false;
      return [0.2, 0.5, 0.8].some(
        (p) =>
          !owner.contains(
            document.elementFromPoint(b.x + b.width / 2, b.y + p * b.height),
          ),
      );
    })
    .map(({ target }) => target.className);
}

test('the pilot, the geese, and the next run stay in reach on a short final scorecard', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await solveCase(page);
  const ending = page.getByRole('heading', { name: 'Eggatha’s in the boot!' });
  await expect(ending).toBeVisible();
  await expect(page.locator('.result-stamp')).toHaveText('GRAND TOUR COMPLETE');
  await expect(page.locator('#interview-answer')).toContainText(
    'practice chicken',
  );
  for (const [width, height] of [
    [320, 450],
    [320, 568],
    [510, 579],
    [568, 320],
    [667, 375],
    [375, 667],
    [390, 844],
    [912, 610],
    [910, 501],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect.soft(await page.evaluate(hidden), width + 'x' + height).toEqual([]);
  }
  await page
    .getByRole('button', { name: 'Judges and routine breakdown' })
    .click();
  await expect(page.locator('.juror-fee')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('reading the three decisions never leaves a sliced headline under the rim', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await solveCase(page);
  const why = page.getByRole('button', {
    name: 'Judges and routine breakdown',
  });
  const headline = page.locator('.boot-headline');
  for (const [width, height] of [
    [375, 667],
    [568, 300],
    [320, 450],
    [320, 568],
    [390, 844],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await why.click();
    const receipts = page.locator('.juror-fee');
    await expect(receipts.last()).toBeInViewport({ ratio: 0.98 });
    await expect(receipts.first()).toBeInViewport({ ratio: 0.98 });
    const cropped = await page.locator('.result-content').evaluate((root) => {
      const b = root.getBoundingClientRect();
      return [
        ...root.querySelectorAll(
          '.result-overview > *, .result-distance, .landing-lesson',
        ),
      ]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top < b.top - 1 && rect.bottom > b.top + 1;
        })
        .map((el) => el.className);
    });
    expect.soft(cropped, width + '×' + height).toEqual([]);
    await why.click();
    await expect(headline).toBeInViewport({ ratio: 0.98 });
  }
  expect(errors).toEqual([]);
});
