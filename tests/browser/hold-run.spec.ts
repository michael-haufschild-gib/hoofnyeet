import { quickCountdown } from './inputs';
import { test, expect } from './fixtures';

test('holding Space from the countdown reaches full gallop, never jumps or flaps by itself', async ({
  page,
}) => {
  await page.goto('/');
  await quickCountdown(page);
  expect(await page.evaluate(() => window.__hoof.run?.assisted)).toBe(false);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.taps), {
      timeout: 1900,
    })
    .toBeGreaterThanOrEqual(6);
  await page.waitForFunction(() => window.__hoof.snapshot().jump.ready);
  const run = await page.evaluate(() => {
    const s = window.__hoof.state;
    return { speed: s.speed, taps: s.taps, phase: s.phase };
  });
  await page.keyboard.press('ArrowUp');
  expect(run.phase).toBe('runup');
  expect(run.speed).toBeGreaterThan(298);
  expect(run.taps).toBeGreaterThan(13);
  await page.waitForFunction(
    () =>
      window.__hoof.state.phase === 'flight' &&
      window.__hoof.state.phaseTime > 0.5,
  );
  await page.keyboard.down('Space');
  const flaps = await page.evaluate(() => {
    const s = window.__hoof.state;
    return { left: s.flaps, all: s.maxFlaps };
  });
  expect(flaps.left).toBe(flaps.all);
  await page.keyboard.up('Space');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => window.__hoof.state.flaps)).toBe(
    flaps.all - 1,
  );
});

test('a remapped Run key stops on release and cannot repeat across pause', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(() => window.__hoof.setPreference('primaryKey', 'KeyG'));
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.keyboard.down('g');
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.6);
  await page.keyboard.up('g');
  const taps = await page.evaluate(() => window.__hoof.state.taps);
  expect(taps).toBeGreaterThan(2);
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 1);
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(taps);
  await page.keyboard.down('g');
  await page.keyboard.press('Escape');
  const before = await page.evaluate(() => window.__hoof.state.taps);
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.keyboard.down('g');
  const now = await page.evaluate(() => window.__hoof.state.time);
  await page.waitForFunction(
    (then) => window.__hoof.state.time > then + 0.32,
    now,
  );
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(before);
  await page.keyboard.up('g');
});
