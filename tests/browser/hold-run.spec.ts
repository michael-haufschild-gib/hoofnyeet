import { waitForTakeoff, expectGallop, quickCountdown } from './inputs';
import { test, expect, openArena, type Page } from './fixtures';
import { course, stage } from './result-field';

test.use({ preload: false });

test('a returning player can mix both pairs from gallop through the crash', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const storageKey = 'hoof-and-yeet:v2';
    const save = JSON.parse(
      localStorage.getItem(storageKey) ?? '{"version":2}',
    );
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        ...save,
        controlsSeen: true,
        rounds: 2,
        primaryKey: 'Space',
        secondaryKey: 'ArrowUp',
      }),
    );
  });
  await page.goto('/');
  await quickCountdown(page);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const caps = page.locator('.pad-inputs kbd');
  await expect(caps).toHaveText(['← / A', '↑ / W', '→ / D']);
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.__hoof.state.taps >= 3);
  await expect(caps).toHaveText(['←', '↑', '→']);
  await waitForTakeoff(page);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('a');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  await expect(caps).toHaveText(['A', 'W', 'D']);
  await page.keyboard.press('a');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.__hoof.state.flips > 0);
  await expect(caps).toHaveText(['←', '↑', '→']);
  expect(await page.evaluate(() => window.__hoof.state.airAct?.wings)).toBe(1);
  if (info.project.name === 'chromium')
    await page.screenshot({ path: info.outputPath('horizontal.png') });
  await page.waitForFunction(() => window.__hoof.state.phase === 'landing');
  await page.keyboard.press('a');
  await page.keyboard.press('ArrowRight');
  expect(
    await page.evaluate(() => window.__hoof.state.wreck?.show?.bounces),
  ).toBe(1);
  expect(
    await page.evaluate(
      () => window.__hoof.state.wreck?.show?.antics?.switches,
    ),
  ).toBe(1);
});

test('holding D from the countdown reaches full gallop without firing a move after takeoff', async ({
  page,
}) => {
  await page.goto('/');
  await quickCountdown(page);
  expect(await page.evaluate(() => window.__hoof.run?.assisted)).toBe(false);
  const pads = page.locator('.action-pad');
  await expect(pads.first()).toHaveAccessibleName('JUMP');
  await expect(pads.last()).toHaveAccessibleName('RUN');
  const sides = await pads.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().x < innerWidth / 2),
  );
  expect(sides).toEqual([true, false]);
  await page.keyboard.down('d');
  await expectGallop(page, 6);
  await expect(pads.last()).toHaveAttribute('data-held', '');
  await expect(pads.first()).not.toHaveAttribute('data-held', '');
  await expect(page.locator('.pad-inputs kbd')).toHaveText(['A', 'W', 'D']);
  expect(await page.evaluate(() => window.__hoof.playInput)).toBe('keyboard');
  await waitForTakeoff(page);
  const run = await page.evaluate(() => {
    const s = window.__hoof.state;
    return { speed: s.speed, taps: s.taps, phase: s.phase };
  });
  await page.keyboard.press('a');
  expect(run.phase).toBe('runup');
  expect(run.speed).toBeGreaterThan(298);
  expect(run.taps).toBeGreaterThan(13);
  await expect(pads.first()).toHaveAccessibleName('BUCK');
  await expect(pads.last()).toHaveAccessibleName('BITE');
  await expect(pads.last()).not.toHaveAttribute('data-held', '');
  await expect(page.locator('.pad-inputs kbd')).toHaveText(['A', 'W', 'D']);
  await page.waitForFunction(
    () =>
      window.__hoof.state.phase === 'flight' &&
      window.__hoof.state.phaseTime > 0.5,
  );
  await page.keyboard.down('d');
  const flaps = await page.evaluate(() => {
    const s = window.__hoof.state;
    return { left: s.flaps, all: s.maxFlaps };
  });
  expect(flaps.left).toBe(flaps.all);
  expect(await page.evaluate(() => window.__hoof.state.flips)).toBe(0);
  await page.keyboard.up('d');
  await page.keyboard.press('a');
  expect(await page.evaluate(() => window.__hoof.state.flaps)).toBe(
    flaps.all - 1,
  );
});

test('a remapped Run key stops on release and cannot repeat across pause', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(() =>
    window.__hoof.setPreference('secondaryKey', 'KeyG'),
  );
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('d');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
  await page.keyboard.down('g');
  const start = await page.evaluate(() => window.__hoof.state.time);
  await page.waitForFunction(
    (since) => window.__hoof.state.time >= since + 0.45,
    start,
  );
  await page.keyboard.up('g');
  const taps = await page.evaluate(() => window.__hoof.state.taps);
  expect(taps).toBeGreaterThan(2);
  const released = await page.evaluate(() => window.__hoof.state.time);
  await page.waitForFunction(
    (since) => window.__hoof.state.time >= since + 0.4,
    released,
  );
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

async function holdWhileLoading(page: Page, held: boolean) {
  const release = Promise.withResolvers<void>();
  await page.route('**/art/sprites.json', async (route) => {
    await release.promise;
    await route.continue();
  });
  const errors = await openArena(page);
  await page.evaluate(() => {
    const c = window.__hoof;
    c.startRun('tour');
    void c.launch();
  });
  await expect(
    page.getByText('Preparing course', { exact: true }),
  ).toBeVisible();
  try {
    await page.keyboard.press('a');
    await page.keyboard.down('d');
    // Native auto-repeat can't count as a second tap.
    await page.keyboard.down('d');
    if (!held) await page.keyboard.up('d');
    expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(0);
  } finally {
    release.resolve();
  }
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const start = await page.evaluate(() => window.__hoof.state.time);
  await page.waitForFunction(
    (at) => window.__hoof.state.time > at + 0.25,
    start,
  );
  expect(errors).toEqual([]);
  return page.evaluate(() => ({
    taps: window.__hoof.state.taps,
    input: window.__hoof.playInput,
    held: [...window.__hoof.held],
  }));
}

test('hold Run through loading to start a Tour gallop', async ({ page }) => {
  const run = await holdWhileLoading(page, true);
  expect(run.taps).toBeGreaterThan(1);
  expect(run.input).toBe('keyboard');
  expect(run.held).toEqual(['KeyD']);
  await expect(page.locator('.pad-inputs kbd')).toHaveText(['A', 'W', 'D']);
  await waitForTakeoff(page);
  await page.keyboard.up('d');
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
});

test('a Run released while loading leaves the Tour waiting', async ({
  page,
}) => {
  const run = await holdWhileLoading(page, false);
  expect(run.taps).toBe(0);
  expect(run.held).toEqual([]);
});

test('holding Enter on Play Tour leaves the first route choice open', async ({
  page,
}) => {
  const errors = await openArena(page);
  const start = page.getByRole('button', { name: /^PLAY TOUR/ });
  await expect(start).toBeEnabled();
  await start.focus();
  await page.keyboard.down('Enter');
  const first = page.locator('.route-card').first();
  await expect(first).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(first).toBeFocused({ timeout: 1800 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.play-controls')).toBeAttached();
  expect(errors).toEqual([]);
});

test('the scorecard offers Enter immediately to a keyboard player without acting on a held key', async ({
  page,
}) => {
  const errors = await course(page);
  for (const [quick, key] of [
    [true, 'd'],
    [false, 'd'],
    [false, 'Enter'],
    [false, 'Space'],
  ] as const) {
    await stage(page, false);
    await page.evaluate((quick) => {
      const c = window.__hoof;
      c.playInput = 'keyboard';
      if (c.run) c.run.mode = quick ? 'quick' : 'tour';
    }, quick);
    const field = page.locator(quick ? '.arena-pause' : 'canvas');
    await field.focus({ timeout: 3500 });
    await expect(field).toBeFocused();
    await page.keyboard.down(key);
    await stage(page, true);
    const button = page.getByRole('button', {
      name: quick ? 'AGAIN' : 'NEXT',
      exact: true,
    });
    await expect(button).toBeFocused({ timeout: 1800 });
    // The OS can repeat a key after focus moves to the scorecard.
    await page.keyboard.down(key);
    await page.keyboard.up(key);
    await page.keyboard.press('ArrowLeft');
    await expect(button, key).toBeFocused({ timeout: 1800 });
    await expect(button).toBeInViewport();
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  expect(errors).toEqual([]);
});
