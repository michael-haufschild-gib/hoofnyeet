import { test, expect, openArena } from './fixtures';
import { returnHome, quickCountdown } from './inputs';
test('hat selection previews the outfit, applies during play and survives reload without rewriting footage', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await page.evaluate(() => {
    const c = window.__hoof;
    c.save.hats = ['helmet', 'party', 'crown', 'space'];
    c.publish();
  });
  await page.getByRole('button', { name: 'Pony & hats', exact: true }).click();
  const portraits = new Set<string>();
  for (const [hat, name] of [
    ['helmet', 'Safety-ish'],
    ['party', 'Party animal'],
    ['crown', 'Your Neighjesty'],
    ['space', 'Neigh-stronaut'],
  ] as const) {
    const option = page.getByRole('button', { name: new RegExp(name) });
    const before = await page
      .locator('.pony-portrait img')
      .first()
      .getAttribute('src');
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
    await expect(option).toContainText('Equipped');
    if (hat !== 'helmet')
      await expect(
        page.locator('.pony-portrait img').first(),
      ).not.toHaveAttribute('src', before!);
    portraits.add(
      (await page.locator('.pony-portrait img').first().getAttribute('src'))!,
    );
    // The illustrated title has no live pony rig. Check the picture the
    // player actually sees, then the fitted socket once play begins.
    const selection = await page
      .locator('.pony-portrait img')
      .first()
      .evaluate((img) => {
        const renderer = window.__hoof.renderer;
        return {
          hat: renderer.hat,
          matches:
            img.getAttribute('src') === renderer.ponyPortraits().buttercup,
        };
      });
    expect(selection).toEqual({ hat, matches: true });
  }
  expect(portraits.size).toBe(4);
  await page.screenshot({
    path: `output/playwright/accessories-wardrobe-${info.project.name}.png`,
  });
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.screenshot({
    path: `output/playwright/accessories-home-${info.project.name}.png`,
  });
  await quickCountdown(page);
  const fitted = () =>
    page.evaluate(() =>
      window.__hoof.renderer.headwear.view.children
        .filter((part) => part.visible)
        .map((part) => part.label),
    );
  await expect.poll(fitted).toEqual(['space']);
  // Start a stable airborne section; selection itself uses the real pause/settings UI.
  await page.evaluate(() => {
    Object.assign(window.__hoof.state, {
      phase: 'flight',
      x: 2000,
      y: -500,
      vx: 400,
      vy: -30,
      phaseTime: 1,
    });
  });
  await page.waitForFunction(() => window.__hoof.recording().frames.length > 2);
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: /Dressing room/ }).click();
  const oldFrames = await page.evaluate(() =>
    JSON.stringify(window.__hoof.recording().frames),
  );
  await page.getByRole('button', { name: /Party animal/ }).click();
  await expect
    .poll(() => page.evaluate(() => window.__hoof.renderer.hat))
    .toBe('party');
  await expect.poll(fitted).toEqual(['party']);
  expect(
    await page.evaluate(() => JSON.stringify(window.__hoof.recording().frames)),
  ).toBe(oldFrames);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(
    () => window.__hoof.recording().frames.at(-1)?.outfit?.hat === 'party',
  );
  const recording = await page.evaluate(() => window.__hoof.recording());
  expect(recording.frames[0]?.outfit?.hat).toBe('space');
  expect(recording.frames.at(-1)?.outfit?.hat).toBe('party');
  await returnHome(page);
  await page.reload();
  await page.waitForFunction(() => window.__hoof?.ready);
  expect(await page.evaluate(() => window.__hoof.save.hat)).toBe('party');
  await quickCountdown(page);
  expect(
    await page.evaluate(() => window.__hoof.recording().appearance?.hat),
  ).toBe('party');
  expect(errors).toEqual([]);
});
