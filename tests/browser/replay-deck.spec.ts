import { test, expect, type Page } from './fixtures';
import { waitForTakeoff } from './inputs';

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function launch(page: Page) {
  await page.goto('/');
  await button(page, 'Quick play').click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  // A hot run opens its recording before the jump.
  await page.keyboard.down('ArrowRight');
  await waitForTakeoff(page);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
}

test('pose, HUD and cues share a clock during a real replay, speed change, backwards cut and exit from pause', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await launch(page);
  const flip = await page.evaluate(() => {
    const c = window.__hoof;
    c.action('secondary');
    const first = c.frames[c.frames.length - 1];
    c.action('primary');
    const last = c.frames[c.frames.length - 1];
    return {
      capacity: c.state.maxFlaps,
      rolling: first?.flipActive,
      prior: first?.flaps,
      now: last?.flaps,
      exact: last?.time === c.recordTime,
      unique: c.frames.filter((f) => f.time === c.recordTime).length,
      why: c.recordedEvents[c.recordedEvents.length - 1]?.kind,
    };
  });
  expect(flip.capacity).toBeGreaterThan(0);
  expect(flip).toEqual({
    capacity: flip.capacity,
    rolling: true,
    prior: flip.capacity,
    now: flip.capacity - 1,
    exact: true,
    unique: 1,
    why: 'flap',
  });
  await page.waitForFunction(
    () => window.__hoof.state.phase === 'landing' && !!window.__hoof.crash,
  );
  const impact = await page.evaluate(() => {
    const c = window.__hoof;
    c.action('secondary');
    const last = c.frames[c.frames.length - 1];
    const w = last?.wreck;
    return {
      pressed: w?.show?.antics?.last,
      sameTick: w?.show?.antics?.rightAt === w?.time,
      exact: last?.time === c.recordTime,
      unique: c.frames.filter((f) => f.time === c.recordTime).length,
    };
  });
  expect(impact).toEqual({
    pressed: 'secondary',
    sameTick: true,
    exact: true,
    unique: 1,
  });
  // The automatic power follows the first compression. It has its own
  // clock, independent of whether the player touched the right pad.
  await page.waitForFunction(
    () => (window.__hoof.frames.at(-1)?.wreck?.time ?? 0) >= 0.14,
  );
  const released = await page.evaluate(() => {
    const c = window.__hoof;
    const w = c.frames.find((f) => f.wreck && f.wreck.time >= 0.14)?.wreck;
    return { ready: w?.abilityReady, active: !!w && w.abilityAge >= 0 };
  });
  expect(released).toEqual({ ready: false, active: true });
  const replay = button(page, 'Replay');
  await expect(replay).toBeVisible({ timeout: 45_000 });
  const result = await page.evaluate(() => {
    const c = window.__hoof;
    return {
      distance: c.state.distance,
      rounds: c.save.rounds,
      havoc: c.state.havoc,
    };
  });
  await replay.click();
  const deck = page.getByRole('region', { name: 'Replay controls' });
  await expect(deck).toBeVisible();
  await expect(page.locator('.action-pad')).toHaveCount(0);
  expect(await page.evaluate(() => window.__hoof.playback?.sample.phase)).toBe(
    'runup',
  );
  expect(await page.locator('.field-prompt,.pad-clock').count()).toBe(0);
  await button(page, 'Pause replay').click();
  await expect(button(page, 'Play replay')).toBeVisible();
  await expect(page.getByText('Paused.', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Havoc score')).toHaveCount(0);
  const held = await page.evaluate(() => window.__hoof.playback?.time);
  await button(page, 'Next highlight').click();
  const next = await page.evaluate(() => window.__hoof.playback?.time);
  expect(next).toBeGreaterThan(held ?? 0);
  await button(page, 'Previous highlight').click();
  expect(await page.evaluate(() => window.__hoof.playback?.time)).toBeLessThan(
    next ?? 0,
  );
  const slider = page.getByRole('slider', { name: 'Replay timeline' });
  await slider.press('End');
  await expect(page.getByLabel('Havoc score')).toContainText(
    result.havoc.toLocaleString(),
  );
  await slider.press('Home');
  await expect(page.getByLabel('Havoc score')).toHaveCount(0);
  await expect(slider).toHaveValue('0');
  const field = page.locator('canvas').first();
  await field.press('ArrowRight');
  expect(
    await page.evaluate(() => window.__hoof.playback?.time),
  ).toBeGreaterThan(0);
  await field.press('ArrowLeft');
  await expect(slider).toHaveValue('0');
  await field.press('Space');
  await expect(button(page, 'Pause replay')).toBeVisible();
  await field.press('Space');
  await expect(button(page, 'Play replay')).toBeVisible();
  await deck.getByLabel('Playback speed').selectOption('0.25');
  await button(page, 'Play replay').click();
  await page.waitForFunction(() => (window.__hoof.playback?.time ?? 0) > 0.05);
  await button(page, 'Pause replay').click();
  await deck.getByLabel('Playback speed').selectOption('2');
  await expect(slider).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
  await button(page, 'Done').click();
  await expect(replay).toBeVisible();
  expect(
    await page.evaluate(() => {
      const c = window.__hoof;
      return {
        distance: c.state.distance,
        rounds: c.save.rounds,
        havoc: c.state.havoc,
        paused: c.state.paused,
      };
    }),
  ).toEqual({ ...result, paused: false });
  expect(errors).toEqual([]);
});
