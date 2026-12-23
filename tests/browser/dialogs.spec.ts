import { test, expect } from './fixtures';

test('dialog dismissal preserves its picture until exit and returns keyboard focus to its trigger', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  for (const [name, title, dismissal] of [
    ['Pony & hats', 'Pony & hats', 'button'],
    ['Upgrades', 'Upgrades', 'escape'],
    ['Levels', 'Choose a level', 'backdrop'],
  ]) {
    const trigger = page.getByRole('button', { name, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('dialog', { name: title, exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      const popup = document.querySelector('[data-slot="dialog-content"]')!;
      const samples: { title: string; children: number }[] = [];
      const sample = () => {
        if (popup.isConnected)
          samples.push({
            title:
              popup.querySelector('[data-slot="dialog-title"]')?.textContent ??
              '',
            children:
              popup.querySelector('.dialog-body')?.childElementCount ?? 0,
          });
      };
      sample();
      const observer = new MutationObserver(sample);
      observer.observe(popup, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });
      window.__dismissal = { samples, stop: () => observer.disconnect() };
    });
    if (dismissal === 'button')
      await page.getByRole('button', { name: 'Close', exact: true }).click();
    if (dismissal === 'escape') await page.keyboard.press('Escape');
    if (dismissal === 'backdrop') await page.mouse.click(3, 3);
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    const samples = await page.evaluate(() => {
      window.__dismissal.stop();
      return window.__dismissal.samples;
    });
    expect(samples.length).toBeGreaterThan(0);
    expect(
      samples.every((sample) => sample.title === title && sample.children > 0),
      JSON.stringify(samples),
    ).toBe(true);
    await expect(trigger).toBeFocused();
  }
});

test('closing settings leaves gameplay paused and native resume reclaims all three controls', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const bar = page.locator('.topbar');
  expect(await bar.count()).toBe(0);
  const pause = page.getByRole('button', { name: 'Pause game', exact: true });
  await pause.click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await expect(page.getByRole('dialog', { includeHidden: true })).toHaveCount(
    1,
  );
  const toggles = page.getByRole('switch');
  await expect(toggles).toHaveCount(5);
  for (const [i, label] of [
    'Music',
    'Sound effects',
    'Reduced motion',
    'Gentle mode',
    'Controls before each run',
  ].entries())
    await expect(toggles.nth(i)).toHaveAccessibleName(label);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeFocused();
  await resume.click();
  const before = await page.evaluate(() => window.__hoof.state.taps);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(before + 1);
  await pause.click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(bar).toBeVisible();
  await expect(
    bar.getByRole('button', { name: 'Settings and hats' }),
  ).toBeVisible();
});

declare global {
  interface Window {
    __dismissal: {
      samples: { title: string; children: number }[];
      stop: () => void;
    };
  }
}

test('a missing optional menu leaves the title and its instructions usable', async ({
  page,
}) => {
  const menu = /\/app\/quick\/free-play\.tsx\b/;
  const optional = /\/lib\/game\/sharing\/(clip|scorecard|recorder)\.ts\b/;
  const requested: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (menu.test(url) || optional.test(url)) requested.push(url);
  });
  await page.goto('/');
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await expect(quick).toBeEnabled();
  expect(requested).toHaveLength(0);

  await page.route(menu, (route) => route.abort());
  const free = page.getByRole('button', { name: 'Free play', exact: true });
  await free.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('reload');
  await page.keyboard.press('Escape');
  await expect(free).toBeFocused();
  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  await expect(dialog.locator('.lesson')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(quick).toBeEnabled();
});
