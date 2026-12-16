import { test, expect } from './fixtures';

test('the readable verdict accounts for every point and teaches tricks inside its existing disclosure', async ({
  page,
}, info) => {
  if (info.project.name === 'phone')
    await page.setViewportSize({ width: 320, height: 568 });
  if (info.project.name === 'phone-landscape')
    await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const expected = await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const routinePath = '/lib/game/routine.ts',
      simPath = '/lib/game/simulation.ts',
      runPath = '/lib/game/run.ts';
    const routine = await import(routinePath),
      sim = await import(simPath),
      run = await import(runPath);
    let r = routine.newRoutine();
    for (let i = 0; i < 27; i++) {
      r = {
        ...r,
        active: {
          trick: i === 26 ? 'star' : 'tuck',
          at: i,
          linked: true,
          height: 400,
        },
      };
      r = routine.completeTrick(r, {
        time: i + 0.8,
        x: 3500,
        y: -300,
        base: 100,
      });
    }
    r = routine.routineRing(r, 75);
    r = routine.routineRing(r, 75);
    r = routine.finishRoutine(r, {
      time: 28,
      x: 3500,
      y: 0,
      failed: false,
      interrupted: false,
    });
    c.state = Object.assign(sim.createGame(), {
      phase: 'results',
      launched: true,
      x: 3500,
      distance: 745.5,
      flightDistance: 690,
      style: routine.routineScore(r),
      havoc: 1680,
      routine: r,
    });
    c.run = { ...run.newRun('quick'), status: 'won' };
    c.screen = 'results';
    c.newHats = [];
    c.publish();
    return { score: c.state.style, technique: r.technical };
  });
  const verdict = page.locator('.routine-verdict');
  await expect(verdict).toBeVisible();
  await expect(verdict).toContainText(`${expected.technique} technique`);
  const fontSizes = await page
    .locator('.judge-paddle span,.routine-equation,.result-stats > span')
    .evaluateAll((els) =>
      els.map((el) => parseFloat(getComputedStyle(el).fontSize)),
    );
  expect(fontSizes.every((size) => size >= 11)).toBe(true);
  const next = page.getByRole('button', { name: 'AGAIN', exact: true });
  const bounds = await next.boundingBox();
  expect(bounds!.y).toBeGreaterThan(0);
  expect(bounds!.y + bounds!.height).toBeLessThan(
    await page.evaluate(() => innerHeight),
  );
  await verdict
    .getByRole('button', { name: 'Judges and routine breakdown' })
    .click();
  const ledger = page.getByRole('list', { name: 'Scored tricks' });
  await expect(ledger).toBeVisible();
  await expect(ledger).toContainText('Earlier tricks');
  await expect(ledger).toContainText('2 rings');
  await expect(ledger).toContainText('Flap during a roll');
  const sum = await ledger
    .locator('li > b')
    .evaluateAll((els) =>
      els.reduce(
        (total, el) => total + Number(el.textContent!.replace('+', '')),
        0,
      ),
    );
  expect(sum).toBe(expected.score);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
  const expanded = await next.boundingBox();
  expect(
    (await page.locator('.routine-scroll').boundingBox())!.height,
  ).toBeGreaterThanOrEqual(42);
  expect(expanded!.y + expanded!.height).toBeLessThan(
    await page.evaluate(() => innerHeight),
  );
  expect(
    await next.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    }),
  ).toBe(true);
  // Portrait has one information scroll owner; the short two-column layout
  // keeps the ledger independent. Exercise native scrolling, not scrollTop on
  // an inner element that may itself be clipped by an outer viewport.
  const outerScrolls = await page
    .locator('.result-content')
    .evaluate((el) => getComputedStyle(el).display !== 'contents');
  const owner = page.locator(
    outerScrolls ? '.result-content' : '.routine-scroll',
  );
  if (outerScrolls) {
    expect(
      await page
        .locator('.routine-scroll')
        .evaluate((el) => el.scrollHeight - el.clientHeight),
      'The expanded ledger must not trap swipes inside a second scroll area',
    ).toBeLessThanOrEqual(1);
  }
  const ownerBox = (await owner.boundingBox())!;
  const listBox = (await page.locator('.routine-scroll').boundingBox())!;
  await page.mouse.move(
    ownerBox.x + ownerBox.width / 2,
    Math.min(ownerBox.y + ownerBox.height - 8, listBox.y + 12),
  );
  const scrollToEnd = async (end: boolean) => {
    await expect
      .poll(async () => {
        if (info.project.name === 'phone') {
          // Playwright mobile WebKit has no wheel/swipe API. Verify its real
          // browser scroll layout programmatically; other engines use wheels.
          await owner.evaluate((el, down) => {
            el.scrollTop = down ? el.scrollHeight : 0;
          }, end);
        } else await page.mouse.wheel(0, end ? 800 : -800);
        return owner.evaluate((el, down) => {
          return down
            ? el.scrollHeight - el.clientHeight - el.scrollTop <= 2
            : el.scrollTop <= 2;
        }, end);
      })
      .toBe(true);
  };
  await scrollToEnd(true);
  await expect(ledger.locator('.routine-finish')).toBeInViewport();
  const panelBounds = (await page.locator('.result-screen').boundingBox())!;
  const arenaBounds = (await page.locator('.arena').boundingBox())!;
  expect(panelBounds.y).toBeGreaterThan(arenaBounds.y);
  expect(panelBounds.y + panelBounds.height).toBeLessThan(
    arenaBounds.y + arenaBounds.height,
  );
  expect(
    await next.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    }),
  ).toBe(true);
  await page.screenshot({
    path: `output/playwright/polish-20260910/verdict-${info.project.name}-expanded.png`,
  });
  await page.mouse.move(
    ownerBox.x + ownerBox.width / 2,
    ownerBox.y + ownerBox.height / 2,
  );
  await scrollToEnd(false);
  await expect(
    verdict.getByRole('button', { name: 'Judges and routine breakdown' }),
  ).toBeInViewport();
  await verdict
    .getByRole('button', { name: 'Judges and routine breakdown' })
    .click();
  await next.click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'countdown');
  expect(
    await page.evaluate(() => window.__hoof.state.routine?.completed),
  ).toBe(0);
});
