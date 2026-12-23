import { quickCountdown } from './inputs';
import { test, expect, openTitleAt } from './fixtures';

test('illustrated title buttons stay clear of the flying pony and help teaches the saved controls', async ({
  page,
}, info) => {
  const help = page.getByRole('button', { name: 'How to play', exact: true });
  const guide = page.getByRole('dialog', { name: 'How to play' });
  const sizes: [number, number][] =
    info.project.name === 'phone'
      ? [
          [320, 568],
          [390, 844],
          [375, 667],
          [820, 1180],
          [1180, 820],
        ]
      : info.project.name === 'phone-landscape'
        ? [
            [915, 412],
            [568, 320],
          ]
        : [
            [1280, 720],
            [1024, 600],
            [1560, 1280],
            [1920, 1080],
            [2560, 1440],
            [768, 1024],
            [620, 900],
          ];
  for (const [width, height] of sizes) {
    await openTitleAt(page, width, height);
    await expect(
      page.getByRole('heading', { name: 'Hoof & Yeet', exact: true }),
    ).toBeVisible();

    await expect(page.locator('.home-actions .press')).toHaveCount(3);
    const hero = page.getByRole('button', { name: 'Boop Buttercup' });
    await expect(hero).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Quick play', exact: true }),
    ).toBeEnabled();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(
          document.querySelectorAll<HTMLImageElement>('.cover-art img'),
          (img) => img.decode(),
        ),
      );
    });
    const frame = await page.evaluate(() => {
      function box(selector: string) {
        const el = document.querySelector(selector);
        if (!el) throw Error('Missing ' + selector);
        const b = el.getBoundingClientRect();
        const inside = document.elementFromPoint(
          b.x + b.width / 2,
          b.y + b.height / 2,
        );
        return {
          label: selector,
          left: b.x,
          top: b.y,
          bottom: b.bottom,
          right: b.right,
          height: b.height,
          width: b.width,
          owns: el.contains(inside),
          transform: getComputedStyle(el).transform,
        };
      }
      return {
        pageHeight: document.documentElement.scrollHeight,
        pageWidth: document.documentElement.scrollWidth,
        pony: box('.boop'),
        pose: box('.boop .m-sail').transform,
        title: box('.arcade-logo img'),
        buttons: [
          '.record-button',
          '.help-button',
          '.header-actions > :first-child',
          '.header-actions > :last-child',
          '.quick-play',
          '.home-actions .free-play',
          '.home-actions > .start-button',
          ...[1, 2, 3, 4].map(
            (n) => '.home-destinations > :nth-child(' + n + ')',
          ),
        ].map(box),
      };
    });
    expect(frame.pageHeight).toBeLessThanOrEqual(height + 1);
    expect(frame.pageWidth).toBeLessThanOrEqual(width + 1);
    expect(frame.pony.height).toBeGreaterThan(125);
    expect(frame.pony.width).toBeGreaterThan(160);
    if (width >= 1400) expect(frame.pony.height).toBeGreaterThan(400);
    expect(frame.pony.owns).toBe(true);
    for (const rect of [frame.pony, frame.title, ...frame.buttons]) {
      expect(rect.left, rect.label).toBeGreaterThanOrEqual(0);
      expect(rect.top, rect.label).toBeGreaterThanOrEqual(0);
      expect(rect.right, rect.label).toBeLessThanOrEqual(width);
      expect(rect.bottom, rect.label).toBeLessThanOrEqual(height);
    }
    for (const box of frame.buttons) {
      expect(box.owns, box.label).toBe(true);
      expect(Math.min(box.height, box.width), box.label).toBeGreaterThanOrEqual(
        36,
      );
      // The artwork is a transparent diagonal cutout. Verify its centre
      // stays clear of every active region, including the destination row.
      const body = frame.pony;
      const dx = 0.1 * body.width,
        dy = 0.1 * body.height;
      const intrudes =
        box.left < body.right - dx &&
        box.right > body.left + dx &&
        box.top < body.bottom - dy &&
        box.bottom > body.top + dy;
      expect(
        intrudes,
        width + '×' + height + ' ' + box.label + ' covers the horse',
      ).toBe(false);
    }
    await expect
      .poll(() =>
        page
          .locator('.boop .m-sail')
          .evaluate((el) => getComputedStyle(el).transform),
      )
      .not.toBe(frame.pose);
    await page.screenshot({
      path:
        'output/playwright/home-guide-' +
        info.project.name +
        '-' +
        width +
        'x' +
        height +
        '.png',
    });
    await help.click();
    await expect(guide).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'How to play' }),
    ).toBeVisible();
    const touch = info.project.name.startsWith('phone');
    for (const input of ['Tap left', 'Tap middle', 'Tap right']) {
      if (touch)
        await expect(page.getByText(input, { exact: true })).toBeVisible();
      else await expect(page.getByText(input, { exact: true })).toBeHidden();
    }
    for (const mouse of [
      'or left click',
      'or middle click',
      'or right click',
    ]) {
      if (touch)
        await expect(page.getByText(mouse, { exact: true })).toBeHidden();
      else await expect(page.getByText(mouse, { exact: true })).toBeVisible();
    }
    await expect(page.locator('.guide-action > b')).toHaveText([
      'Jump',
      'Yeet',
      'Run',
      'Buck',
      'Yeet',
      'Bite',
      'Flap',
      'Stunt',
      'Air trick',
      'Bounce',
      'Splat',
      'Fart',
    ]);

    if (width >= 1400) {
      const text = await guide
        .locator('.guide-action')
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(text).toBeGreaterThanOrEqual(20);
    }
    await expect(guide.getByText('She bounces on her own.')).toBeVisible();
    await expect(guide).toContainText(
      'Left lifts her. Right farts her forward.',
    );
    await expect(guide).toContainText(
      'SPLAT to roll as she rises or dive as she falls.',
    );
    await page.keyboard.press('Escape');
    await expect(guide).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Boop Buttercup' }).click();
  await expect(page.locator('.sky-surprise')).toHaveText('B’GAWK!');
  await page.getByRole('button', { name: 'Boop Buttercup' }).click();
  await expect(page.locator('.sky-surprise')).toHaveText('OINK!');
  await help.click();
  await page.evaluate(() => {
    window.__hoof.setBindings({
      primaryKey: 'KeyA',
      secondaryKey: 'KeyW',
      specialKey: 'ArrowUp',
    });
  });
  await expect(page.locator('.guide-keyboard .guide-key.primary')).toHaveText(
    'W',
  );
  await expect(page.locator('.guide-keyboard .guide-key.secondary')).toHaveText(
    'A',
  );
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  const inputs = page.locator('.pad-inputs');
  await expect(inputs).toHaveCount(3);
  for (const input of await inputs.all()) {
    if (info.project.name.startsWith('phone')) await expect(input).toBeHidden();
    else await expect(input).toBeVisible();
  }
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await page.evaluate(() =>
    Object.assign(window.__hoof.state, {
      rotation: 2.4,
      flipActive: true,
      flapPose: 0.3,
      y: -220,
      vx: 900,
    }),
  );
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  expect(
    await page.evaluate(() => ({
      phase: window.__hoof.state.phase,
      rotation: window.__hoof.state.rotation,
      y: window.__hoof.state.y,
      flip: window.__hoof.state.flipActive,
      flap: window.__hoof.state.flapPose,
    })),
  ).toEqual({ phase: 'title', rotation: 0, y: 0, flip: false, flap: 0 });
  await help.click();
  await expect(page.getByRole('group', { name: 'How to play' })).toBeVisible();
});

test('Help explains both directions and scrolls with keys on short desktop screens', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'));
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/');
  const help = page.getByRole('button', { name: 'How to play', exact: true });
  await help.focus();
  await page.keyboard.press('Enter');
  const body = page.locator('.dialog-body');
  await expect(body.locator('.guide-inputs kbd')).toHaveText([
    '← / A',
    '↑ / W',
    '→ / D',
  ]);
  await expect(body.locator('.guide-after kbd')).toHaveText([
    '← / A',
    '↑ / W',
    '→ / D',
  ]);
  await expect(body.locator('.guide-pause')).toContainText('Esc or P');
  await page.screenshot({ path: info.outputPath('controls.png') });
  await expect(body).toBeFocused();
  await page.keyboard.press('End');
  await expect(
    body.getByText('Bribe the geese for bonus style'),
  ).toBeInViewport({ ratio: 0.99 });
  // Let End finish the browser's native animated scroll before reversing it.
  await expect
    .poll(() =>
      body.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThanOrEqual(1);
  await page.keyboard.press('Home');
  await expect(body.locator('.guide-inputs')).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-slot="dialog-close"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});

test('the animated title stays responsive with idle shader owners', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const owner = await page.locator('.boop .m-sail').evaluate(async (image) => {
    const c = window.__hoof;
    const before = c.state.time;
    const nextFrame = () => new Promise(requestAnimationFrame);
    const animation = image.getAnimations()[0];
    if (!animation) throw new Error('Missing title animation');
    await animation.ready;
    const started = Number(animation.currentTime);
    for (let i = 0; i < 5; i++) await nextFrame();
    return {
      phase: c.state.phase,
      gameTime: c.state.time - before,
      scheduled: c.raf,
      moving: Number(animation.currentTime) > started,
    };
  });
  expect(owner).toEqual({
    phase: 'title',
    gameTime: 0,
    scheduled: 0,
    moving: true,
  });
  await quickCountdown(page);
});
