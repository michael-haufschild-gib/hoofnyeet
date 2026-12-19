import { MOVES } from '../../lib/game/equipment/second';
import { test, expect, openArena, type Page } from './fixtures';
import { expectGallop } from './inputs';

test.use({ preload: false, firstRun: true });

async function delayCourse(page: Page) {
  const release = Promise.withResolvers<boolean>();
  const blocked = Promise.withResolvers<void>();
  let held = false;
  await page.route('**/art/sprites.json', async (route) => {
    if (held) return route.continue();
    held = true;
    blocked.resolve();
    if (await release.promise) await route.continue();
    else await route.fulfill({ status: 503, body: 'Flight delayed' });
  });
  const errors = await openArena(page);
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await quick.click();
  await blocked.promise;
  const guide = page.getByRole('dialog', { name: 'How to play' });
  const bird = guide.locator('.rehearsal');
  const play = guide.getByRole('button', { name: 'Play when ready' });
  const ready = guide.getByRole('button', { name: 'LET’S GO' });
  const run = guide.getByRole('button', { name: 'Practice running' });
  const jump = guide.getByRole('button', { name: 'Practice jumping' });
  await expect(play).toBeEnabled();
  return {
    errors,
    quick,
    guide,
    bird,
    run,
    jump,
    play,
    ready,
    release: release.resolve,
  };
}

test('the chicken jumps before the cast arrives and keeps its pose when the course opens', async ({
  page,
}) => {
  const { bird, guide, ready, run, jump, release, errors } =
    await delayCourse(page);
  const green = guide.locator('.rehearsal[data-step=green]');
  await expect(
    guide.getByRole('progressbar', { name: 'Course assets' }),
  ).toBeVisible();
  await expect(guide.locator('[data-slot="dialog-description"]')).toContainText(
    'speed. Then',
  );
  await expect(guide.locator('.hen-gate,.hen-gold')).toHaveCount(0);
  await jump.click();
  await expect(bird.locator('output')).toHaveText(/run first/i);
  await run.focus();
  await page.keyboard.down('d');
  await green.waitFor({ state: 'visible' });
  await page.keyboard.press('a');
  await page.keyboard.up('d');
  await expect(guide.locator('.guide-keyboard .guide-key')).toHaveText([
    'D',
    'A',
  ]);
  await expect(guide.locator('.pad-map thead kbd')).toHaveText(['A', 'D']);
  await expect(guide.locator('[data-slot="dialog-description"]')).toContainText(
    'Hold D or',
  );
  await expect(bird).toHaveAttribute('data-step', /^(perfect|safe)$/);
  const step = await bird.getAttribute('data-step');
  expect(
    await page.evaluate(() => ({
      tries: window.__hoof.run?.attempt,
      seen: window.__hoof.save.controlsSeen,
      held: window.__hoof.held.size,
      ready: window.__hoof.ready,
    })),
  ).toEqual({ tries: 0, seen: false, held: 0, ready: false });
  release(true);
  await expect(ready).toBeEnabled();
  await expect(bird).toHaveAttribute('data-step', step ?? 'Missing pose');
  await expect(guide.getByRole('progressbar')).toHaveCount(0);
  await run.click();
  await jump.click();
  await expect(bird).toHaveAttribute('data-step', 'perfect');
  await expect(bird.locator('output')).not.toHaveText(
    /bullseye|earlier|later/i,
  );
  await expect(guide.locator('.hen-gold')).toHaveCount(0);
  await run.click();
  await expect(bird).toHaveAttribute('data-step', 'late');
  await expect(guide.locator('.fried-egg')).toBeVisible();
  expect(
    await page.evaluate(() => ({
      paused: window.__hoof.state.paused,
      held: window.__hoof.held.size,
      taps: window.__hoof.state.taps,
      phase: window.__hoof.state.phaseTime,
    })),
  ).toEqual({ paused: true, held: 0, taps: 0, phase: 0 });
  await ready.click();
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.05);
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
  expect(errors).toEqual([]);
});

test('playing early can be cancelled, and a failed course reoffers the guide', async ({
  page,
}) => {
  const { play, quick, guide, ready, release, errors } =
    await delayCourse(page);
  await play.click();
  await expect(
    guide.getByRole('button', { name: 'Starting soon' }),
  ).toBeDisabled();
  await guide.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(quick).toBeEnabled();
  await quick.click();
  await play.click();
  release(false);
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.save.controlsSeen)).toBe(
    false,
  );
  await page.getByRole('button', { name: 'TRY AGAIN' }).click();
  await expect(ready).toBeEnabled();
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(1);
  await ready.click();
  expect(errors).toEqual([]);
});

async function startHeld(page: Page, key: string) {
  const { play, run, release, bird } = await delayCourse(page);
  await run.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('a');
  await expect(bird).toHaveAttribute('data-step', 'perfect');
  await play.click();
  await page.keyboard.down(key);
  release(true);
  await expectGallop(page, 2);
  await page.keyboard.up(key);
  return page.evaluate(() => [...window.__hoof.held]);
}

test('Run after Play when ready carries D into the field without carrying a practice jump', async ({
  page,
}) => {
  expect(await startHeld(page, 'd')).toEqual([]);
});

test('a focused guide lets the queued Right arrow reach the runway', async ({
  page,
}) => {
  expect(await startHeld(page, 'ArrowRight')).toEqual([]);
});

test('an interrupted queued countdown waits for a deliberate resume', async ({
  page,
}) => {
  const { play, guide, release, errors } = await delayCourse(page);
  await play.click();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  release(true);
  await page.waitForFunction(
    () => window.__hoof.screen === 'game' && window.__hoof.ready,
  );
  await expect(guide).toBeHidden();
  expect(
    await page.evaluate(() => ({
      seen: window.__hoof.save.controlsSeen,
      phase: window.__hoof.state.phaseTime,
      paused: window.__hoof.state.paused,
      held: window.__hoof.held.size,
    })),
  ).toEqual({ seen: true, phase: 0, paused: true, held: 0 });
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.1);
  expect(errors).toEqual([]);
});

test('the loading controls fit above the fold in short landscape and tiny portrait', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { guide, play, ready, release, errors } = await delayCourse(page);
  const roles = guide.getByRole('table', { name: 'Moves after jumping' });
  await expect(roles).toContainText('BUCK', { timeout: 2000 });
  await expect(roles).toContainText('BITE');
  await expect(roles).toContainText('riders');
  await expect(roles).toContainText('BOUNCE');
  if (info.project.name.startsWith('phone')) {
    await expect(guide.getByText('Hold left')).toBeVisible();
    await expect(guide.getByText('Tap right')).toBeVisible();
  }
  const advertised = await roles.innerText();

  const sizes = [
    [320, 450],
    [320, 568],
    [390, 844],
    [768, 1024],
    [568, 320],
    [667, 375],
    [1280, 720],
  ] as const;
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          guide.evaluate((dialog) => {
            const r = dialog.getBoundingClientRect();
            const blocked = [...dialog.querySelectorAll('button')].filter(
              (button) => {
                const b = button.getBoundingClientRect();
                const hit = document.elementFromPoint(
                  b.left + b.width / 2,
                  b.top + b.height / 2,
                );
                return (
                  b.height < 43.9 ||
                  b.bottom > r.bottom ||
                  b.bottom > innerHeight ||
                  b.top < 0 ||
                  b.left < 0 ||
                  b.right > innerWidth ||
                  !button.contains(hit)
                );
              },
            );
            return blocked.map((b) => b.textContent);
          }),
        { message: width + ' × ' + height, timeout: 2200 },
      )
      .toEqual([]);

    const cells = roles.locator('tbody td,tbody th');
    await expect(cells).toHaveCount(9);
    await expect(roles).toBeInViewport({ ratio: 0.98 });
    const missed = await cells.evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return (
            b.width < 1 ||
            b.height < 1 ||
            el.scrollWidth > el.clientWidth + 1 ||
            !el.contains(
              document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
            )
          );
        })
        .map((el) => el.textContent),
    );
    expect.soft(missed, width + ' × ' + height).toEqual([]);
    await page.screenshot({
      path: info.outputPath('lesson-' + width + 'x' + height + '.png'),
    });
  }
  await play.click();
  release(true);
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.1);
  await expect(ready).toBeHidden();
  const { ability, beans } = await page.evaluate(() => ({
    ability: window.__hoof.state.ability,
    beans: window.__hoof.state.equipment.includes('beans'),
  }));
  const move = MOVES[ability];
  expect(advertised).toContain(beans ? 'FART BOOST' : 'FLAP');
  expect(advertised).toContain(move.air);
  expect(advertised).toContain(move.ground);
  expect(await page.evaluate(() => window.__hoof.save.controlsSeen)).toBe(true);
  expect(errors).toEqual([]);
});
