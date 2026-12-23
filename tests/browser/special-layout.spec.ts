import { test, expect, type Page } from './fixtures';
import { frozenRunway, controlTick } from './inputs';

test.use({ preload: false });

test('the middle target stays put and plays four different moves without another control', async ({
  page,
}, info) => {
  await frozenRunway(page);
  const mid = page.locator('.special-pad');
  await expect(mid).toHaveAccessibleName('YEET');
  const slot = await mid.boundingBox();
  await page.evaluate(() => {
    const c = window.__hoof;
    Object.assign(c.state, {
      phase: 'flight',
      launched: true,
      x: 1350,
      y: -250,
      vy: -110,
      vx: 255,
    });
    c.publish();
  });
  await expect(mid).toHaveAccessibleName('STUNT');
  for (const [i, move] of [2, 55, 56, 57, 2].entries()) {
    await expect(mid).toHaveAttribute('data-move', String(move));
    await expect(mid.locator('.pad-label')).toHaveText('STUNT');
    expect(await mid.boundingBox()).toEqual(slot);
    if (info.project.name.startsWith('phone')) await mid.tap();
    else await page.keyboard.press(i % 2 ? 'w' : 'ArrowUp');
    const { move: receipt } = await controlTick(page);
    expect(receipt).toEqual(move);
    await expect(mid).toHaveAttribute('data-use', String(i + 1));
    await expect(mid).toBeEnabled();
    await expect(
      mid.locator('progress, [role="meter"], [role="progressbar"]'),
    ).toHaveCount(0);
  }
});

// Inset simulation covers both home-button orientations without depending on
// a particular emulated handset exposing CSS safe-area environment variables.
async function geometry(page: Page, left: number, right: number) {
  return page.locator('.play-controls').evaluate(
    (root, { left, right }) => {
      if (!(root instanceof HTMLElement))
        throw new Error('Missing play surface');
      root.style.setProperty('--safe-left', left + 'px');
      root.style.setProperty('--safe-right', right + 'px');
      const buttons = [...root.querySelectorAll('button')];
      const [jump, special, run] = buttons.map((node) =>
        node.getBoundingClientRect(),
      );
      if (!jump || !special || !run) throw new Error('Three targets required');
      const inside = buttons.every((button) => {
        const box = button.getBoundingClientRect();
        return (
          box.left >= left - 1 &&
          box.right <= innerWidth - right + 1 &&
          box.width >= 48 &&
          box.height >= 48 &&
          box.bottom <= innerHeight
        );
      });
      const reaches = buttons.map((button, index) => {
        const box = button.getBoundingClientRect();
        const x = left + ((innerWidth - left - right) * (index + 1)) / 4;
        return button.contains(
          document.elementFromPoint(x, box.top + box.height / 2),
        );
      });
      const arena = document.querySelector('canvas')?.getBoundingClientRect();
      return {
        inside,
        reaches,
        aligned: jump.top === special.top && special.top === run.top,
        spaced: jump.right < special.left && special.right < run.left,
        clear: !!arena && arena.bottom <= special.top + 1,
      };
    },
    { left, right },
  );
}

test('the three targets leave the field clear and both original thumb positions playable', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('phone'), 'Touch geometry');
  await frozenRunway(page);
  for (const [width, height, left, right] of [
    [320, 568, 10, 10],
    [390, 844, 14, 14],
    [568, 320, 44, 12],
    [844, 390, 12, 48],
    [915, 412, 53, 53],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => geometry(page, left, right), {
        message: 'At ' + width + 'px',
      })
      .toEqual({
        inside: true,
        reaches: [true, true, true],
        aligned: true,
        spaced: true,
        clear: true,
      });
  }
});

test('one action per pad stays on one line even in tiny landscape', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone', 'Smallest touch targets');
  await frozenRunway(page);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const phase of ['runup', 'approach', 'flight'] as const) {
      await page.evaluate((phase) => {
        const c = window.__hoof;
        Object.assign(c.state, {
          phase,
          launchSpan: phase === 'approach' ? 230 : undefined,
          launched: phase === 'flight',
        });
        c.publish();
      }, phase);
      await expect(page.locator('.special-pad')).toHaveAccessibleName(
        phase === 'flight' ? 'STUNT' : 'YEET',
      );
      const faces = await page
        .locator('.play-controls button')
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            const labels = node.querySelectorAll('.pad-label b');
            const label = labels[0];
            if (labels.length !== 1 || !label) return false;
            const rect = label.getBoundingClientRect();
            return (
              rect.height <=
                parseFloat(getComputedStyle(label).lineHeight) + 1 &&
              rect.left >= box.left + 2 &&
              rect.right <= box.right - 2 &&
              rect.top >= box.top + 2 &&
              rect.bottom <= box.bottom - 2 &&
              label.scrollWidth <= rect.width + 1
            );
          }),
        );
      expect(faces, width + ' ' + phase).toEqual([true, true, true]);
    }
  }
});
