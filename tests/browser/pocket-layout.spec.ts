import { newRun } from '../../lib/game/run';
import { expect, test, type Page } from './fixtures';

test.use({ preload: false });

async function menu(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

// The old visualViewport fallback can report fewer pixels than @media sees.
async function mobileHeight(
  page: Page,
  width: number,
  height: number,
  visible: number,
) {
  await page.setViewportSize({ width, height });
  if (visible === height) return;
  await page.evaluate((pixels) => {
    document.documentElement.style.setProperty('--screen-h', pixels + 'px');
  }, visible);
}

async function greenJump(page: Page) {
  await menu(page);
  const run = newRun('tour', 713);
  run.stage = 8;
  run.world = 'moon';
  run.status = 'playing';
  await page.evaluate(async (run) => {
    const game = window.__hoof;
    await game.prepareField();
    game.setExporting(true);
    game.save.reduced = true;
    game.run = run;
    game.screen = 'game';
    Object.assign(game.state, {
      world: run.world,
      phase: 'runup',
      reactive: true,
      contentVersion: run.contentVersion,
      paused: false,
      boss: true,
      speed: 281,
    });
    game.state.x = game.snapshot().jump.center;
    game.publish();
  }, run);
  await expect(page.locator('.action-pad.secondary.hot')).toHaveAccessibleName(
    'JUMP',
  );
}

test('the jump stays clear and the boss objective fits in Pause on compact screens', async ({
  page,
}) => {
  await greenJump(page);
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [568, 320],
    [667, 375],
    [812, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    const cue = page.locator('.action-pad.secondary.hot');
    await expect(page.locator('.pad-clock')).toHaveCount(1);
    await expect(page.locator('.action-pad progress')).toHaveCount(0);
    await expect(cue.locator('.pad-clock .bank-green')).toBeInViewport({
      ratio: 1,
    });
    await expect(cue.locator('.bank-gold')).toBeInViewport({ ratio: 1 });
    await expect(cue).toBeInViewport({ ratio: 1 });
    const overrun = await page
      .locator('.play-controls')
      .evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(overrun, width + 'px jump button overrun').toBeLessThanOrEqual(1);
    const goal = page.getByRole('group', { name: 'Boss objective' });
    await expect(goal).toHaveCount(0);
    await expect(page.locator('.hud')).toBeEmpty();
    await page.getByRole('button', { name: 'Pause game' }).click();
    await expect(goal).toBeInViewport({ ratio: 1 });
    const target = await goal.innerText();
    expect(target).toMatch(/340 m/);
    expect(target).toMatch(/3 hits/);
    expect(target).toMatch(/800 havoc/);
    expect(target).toMatch(/0\/2 bounces/);
    expect(target).toMatch(/Catch/);
    expect(target).toMatch(/bounces\s*Riders auto-fire/);
    await page.getByRole('button', { name: 'RESUME' }).click();
    await expect(goal).toHaveCount(0);
    await expect(cue).toBeInViewport({ ratio: 1 });
  }
  await page.evaluate(() => {
    const game = window.__hoof;
    game.state.launched = true;
    game.state.phase = 'flight';
    game.state.bossHits = 2;
    game.publish();
  });
  await expect(page.locator('.metres')).toHaveCount(1);
  await page.getByRole('button', { name: 'Pause game' }).click();
  const flight = page.getByRole('group', { name: 'Boss objective' });
  await expect(flight).toContainText('2/3 hits', { useInnerText: true });
  await expect(flight).toContainText('Catch', { useInnerText: true });
});

test('the pause card and its controls fit short landscape phones without horizontal clipping', async ({
  page,
}) => {
  await greenJump(page);
  await page.getByRole('button', { name: 'Pause game' }).click();
  const card = page.getByRole('dialog', { name: 'Paused.' });
  for (const [width, height] of [
    [540, 300],
    [568, 320],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(card).toBeInViewport({ ratio: 1 });
    for (const name of ['RESUME', 'Settings', 'Home']) {
      await expect(
        card.getByRole('button', { name, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
  }
});

test('a borrowed Quick kit keeps Pause and Home above mobile browser bars', async ({
  page,
}) => {
  await menu(page);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.getByRole('button', { name: 'Pause game' }).click();
  const card = page.getByRole('dialog', { name: 'Paused.' });
  await expect(
    card.getByRole('region', { name: 'Borrowed gear' }),
  ).toBeVisible();
  await expect(card.getByRole('button', { name: 'RESUME' })).toBeFocused();
  const home = card.getByRole('button', { name: 'Home', exact: true });
  await expect(home).toHaveAccessibleDescription('');
  for (const [width, height, visible] of [
    [568, 320, 215],
    [320, 568, 450],
    [667, 375, 267],
  ] as const) {
    await mobileHeight(page, width, height, visible);
    const bounds = await card.evaluate((node) => {
      const { top, bottom } = node.getBoundingClientRect();
      return { top, bottom };
    });
    expect(bounds.top, width + 'px').toBeGreaterThanOrEqual(0);
    expect(bounds.bottom, width + 'px').toBeLessThanOrEqual(visible);
    await expect(home).toBeInViewport({ ratio: 1 });
  }
});

test('a saved tour leaves every destination reachable above mobile browser bars', async ({
  page,
}) => {
  const parked = newRun('tour', 311);
  parked.stage = 1;
  await menu(page);
  await page.evaluate((run) => {
    window.__hoof.save.run = run;
    window.__hoof.publish();
  }, parked);
  const fresh = page.getByRole('button', { name: 'New tour', exact: true });
  await expect(fresh).toBeVisible();
  for (const [width, height, visible = height] of [
    [320, 450],
    [568, 215],
    [320, 568],
    [568, 320],
    [320, 568, 450],
    [568, 320, 215],
  ] as const) {
    await mobileHeight(page, width, height, visible);
    // Programmatic scrollIntoView can scroll overflow:hidden ancestors a thumb cannot.
    await page.getByRole('main').evaluate((root) => {
      root.scrollTop = root.scrollHeight;
    });
    const buttons = await page
      .locator('.home-actions button,.home-destinations button')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const b = node.getBoundingClientRect();
          return {
            label: node.textContent,
            bottom: b.bottom,
            height: b.height,
            owns: node.contains(
              document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
            ),
          };
        }),
      );
    expect(buttons).toHaveLength(8);
    expect(buttons[0]?.label).toMatch(/Quick play/);
    expect(buttons[1]?.label).toMatch(/Free play/);
    for (const button of buttons) {
      const message = width + 'px ' + button.label;
      expect(button.bottom, message).toBeLessThanOrEqual(visible + 1);
      expect(button.height, message).toBeGreaterThanOrEqual(36);
      expect(button.owns, message).toBe(true);
    }
  }
});

test('the course buttons keep their entire action visible inside each short route card', async ({
  page,
}) => {
  await menu(page);
  await page.getByRole('button', { name: 'PLAY TOUR' }).click();
  for (const [width, height, visible = height] of [
    [568, 220],
    [568, 265],
    [667, 270],
    [568, 320, 220],
    [667, 375, 270],
  ] as const) {
    await mobileHeight(page, width, height, visible);
    const actions = page.locator('.route-go');
    await expect(actions).toHaveCount(2);
    await page.locator('.planning-screen').evaluate((sheet) => {
      sheet.scrollTop = sheet.scrollHeight;
    });
    for (const action of await actions.all()) {
      const inset = await action.evaluate((el) => {
        const card = el.closest('.route-card');
        if (!card) throw Error('Missing route button');
        return (
          card.getBoundingClientRect().bottom -
          el.getBoundingClientRect().bottom
        );
      });
      expect(inset, 'course action at height ' + height).toBeGreaterThanOrEqual(
        3,
      );
      await expect(action).toBeInViewport({ ratio: 1 });
    }
  }
});

test('all twenty-four destinations and their full names fit both small world pickers', async ({
  page,
}) => {
  await menu(page);
  for (const name of ['Levels', 'Free play']) {
    await page.getByRole('button', { name, exact: true }).click();
    const grid = page.locator('.level-browser button');
    await expect(grid).toHaveCount(24);
    for (const [width, height] of [
      [320, 450],
      [320, 568],
      [375, 667],
      [430, 568],
      [540, 521],
      [568, 320],
      [667, 375],
      [667, 611],
      [749, 667],
      [844, 390],
    ] as const) {
      await page.setViewportSize({ width, height });
      const hidden = await grid.evaluateAll((buttons) => {
        const box = document
          .querySelector('.dialog-body')!
          .getBoundingClientRect();
        const shuffle = document
          .querySelector('.browse-shuffle button')
          ?.getBoundingClientRect();
        return buttons
          .filter((button) => {
            const b = button.getBoundingClientRect();
            const text = document.createRange();
            text.selectNodeContents(button.querySelector('b')!);
            const ink = text.getBoundingClientRect();
            const first = document.elementFromPoint(
              b.x + b.width / 2,
              b.y + b.height / 2,
            );
            return (
              !button.contains(first) ||
              b.top < box.top ||
              b.bottom > box.bottom ||
              b.height < 44 ||
              ink.left < b.left ||
              ink.right > b.right ||
              ink.top < b.top ||
              ink.bottom > b.bottom ||
              (shuffle && shuffle.bottom + 3 > b.top)
            );
          })
          .map((button) => button.textContent);
      });
      expect.soft(hidden, name + ' ' + width + '×' + height).toEqual([]);
    }
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});

test('the two local feuds play out on the same three level buttons', async ({
  page,
}) => {
  await menu(page);
  await page.setViewportSize({ width: 320, height: 568 });
  const lines: [string, string, string][] = [
    ['Eggatha’s lost her cock.', 'Porkchop’s having a birthday.', 'Play here'],
    [
      'The baler’s crowing at dawn.',
      'The cake’s eaten the guests.',
      'Crash here',
    ],
    [
      '“I’ve never swallowed a cock.”',
      '“Go on, birthday boy. Blow me.”',
      'Wreck boss',
    ],
  ];
  for (const [stage, [farm, cake, action]] of lines.entries()) {
    const run = newRun('tour', 713);
    run.stage = stage;
    await page.evaluate((current) => {
      const controller = window.__hoof;
      controller.run = current;
      controller.screen = 'briefing';
      controller.publish();
    }, run);
    await expect(page.locator('.route-copy p')).toHaveText([farm, cake], {
      timeout: 1800,
    });
    await expect(page.locator('.route-go')).toHaveText([action, action]);
    const barn = page.locator('.route-card').first();
    await expect(barn).toHaveAccessibleDescription(new RegExp(farm));
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [667, 375],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(barn.locator('p')).toBeInViewport({
        ratio: 1,
        timeout: 1200,
      });
    }
    await expect(barn.locator('.route-rival')).toHaveCount(Number(stage === 2));
    if (stage === 2)
      await expect(barn.locator('.route-rival')).toHaveCSS(
        'background-image',
        /rival-farm\.webp/,
      );
  }
});
