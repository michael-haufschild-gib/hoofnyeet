import { test, expect, openArena, type Page } from './fixtures';
import { quickCountdown } from './inputs';

async function compose(
  page: Page,
  phase: 'gallop' | 'jump' | 'guest' | 'legacy',
) {
  await page.evaluate(async (phase) => {
    const c = window.__hoof;
    c.setExporting(true);
    const sim = '/lib/game/simulation.ts',
      path = '/lib/game/catalogue/crew.ts';
    const {
      land,
      jumpTarget,
      applyCrashFrame,
    }: typeof import('../../lib/game/simulation') = await import(sim);
    const {
      boardingOrder,
      passGate,
      untilGate,
    }: typeof import('../../lib/game/catalogue/crew') = await import(path);
    const s = c.state;
    s.paused = false;
    s.phase = 'runup';
    s.speed = 361;
    s.x = phase === 'gallop' ? 140 : jumpTarget(s).center;
    s.vx = s.speed;
    if (phase === 'guest' || phase === 'legacy') {
      s.phase = 'flight';
      s.launched = true;
      s.phaseTime = 0.92;
      s.flipActive = false;
      s.x = 3126;
      s.flaps = 2;
      s.y = -815;
      s.vy = -120;
      s.crew = boardingOrder(s.world, s.seed);
      // This pose tests the roll. An unpopped Quick play bubble would
      // correctly take priority on the other button at the same instant.
      if (s.bill?.opening === 'bubbles') s.crew.bubble = { at: 0.7, won: true };
    }
    if (phase === 'legacy') {
      if (!c.physics || !s.crew || !c.run) throw Error('Missing world');
      s.contentVersion = c.run.contentVersion = 7;
      // Freeze legacy equipment so a ghostly Quick deal cannot add a fourth kick.
      s.equipment = ['spring'];
      s.ability = 'spring';
      s.crew = passGate(s.crew, untilGate(0, 0), true, 0.46);
      land(s);
      c.crash = new c.physics(s);
      applyCrashFrame(s, c.crash.snapshot());
    }
    c.publish();
    c.canvas.focus();
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    c.renderer.draw(s, 0, s.time);
  }, phase);
}

async function tryDevice(page: Page, device: 'keyboard' | 'mouse' | 'touch') {
  const touch = device === 'touch';
  const errors = await openArena(page);
  await quickCountdown(page);
  await compose(page, 'gallop');
  const field = page.locator('canvas[aria-label="Hoof and Yeet game field"]');
  const prompt = page.locator('.field-prompt span');
  async function signal(side: 'primary' | 'secondary') {
    await expect(
      page.locator('.field-signal,.bank-field,.jump-gauge,.signal-banner'),
    ).toHaveCount(0);
    if (touch) {
      await expect(prompt).toBeHidden();
      await expect(page.locator('.action-pad.' + side)).toBeEnabled();
      return;
    }
    const secondary = side === 'secondary';
    const expected =
      device === 'mouse'
        ? secondary
          ? 'Click right'
          : 'Click left'
        : secondary
          ? 'Press Up'
          : 'Press Space';
    await expect(prompt).toHaveText(expected);
    await expect(prompt).toBeInViewport({ ratio: 1 });
    const pos = await prompt.evaluate((node) => {
      const b = node.getBoundingClientRect(),
        hero = window.__hoof.renderer.cast.lastShot;
      if (!hero) throw Error('No player position');
      const x = b.left + b.width / 2,
        y = b.top + b.height / 2;
      return {
        gap: Math.hypot(x - hero.x, y - hero.y),
        pass: document.elementFromPoint(x, y)?.tagName,
        font: parseFloat(getComputedStyle(node).fontSize),
      };
    });
    expect(pos.gap).toBeLessThan(284);
    expect(pos.font).toBeGreaterThanOrEqual(35);
    expect(pos.pass).toBe('CANVAS');
  }
  if (touch) await page.locator('.action-pad.primary').tap();
  else if (device === 'mouse') await field.click();
  else await page.keyboard.press('Space');
  await signal('primary');
  await compose(page, 'jump');
  await signal('secondary');
  if (touch) await page.locator('.action-pad.secondary').tap();
  else if (device === 'mouse') await field.click({ button: 'right' });
  else await page.keyboard.press('ArrowUp');
  expect(
    await page.evaluate(() => [
      window.__hoof.state.phase,
      window.__hoof.playInput,
    ]),
  ).toEqual(['approach', device]);
  await expect(prompt).toBeHidden();
  await compose(page, 'guest');
  await signal('secondary');
  expect(
    await page.evaluate(() => window.__hoof.renderer.cast.parade.cue.visible),
  ).toBe(false);
  if (touch) await page.locator('.action-pad.secondary').tap();
  else if (device === 'mouse') await page.keyboard.press('ArrowUp');
  else await field.click({ button: 'right' });
  await signal('primary');
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(prompt).toBeHidden();
  return errors;
}

test('keyboard jump keeps key prompts even with a mouse roll', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'keyboard');
  expect(await tryDevice(page, 'keyboard')).toEqual([]);
});

test('mouse jump keeps mouse prompts even with a keyboard roll', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'mouse');
  expect(await tryDevice(page, 'mouse')).toEqual([]);
});

test('touch jump uses two bottom pads and no instructions on the picture', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('phone'), 'touch');
  expect(await tryDevice(page, 'touch')).toEqual([]);
});

test('legacy kicks and crew remain available from the two fixed buttons', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  await compose(page, 'legacy');
  const press = async (action: string) => {
    const pad = page.locator('.action-pad.' + action);
    if (info.project.name.startsWith('phone')) await pad.tap();
    else await pad.click();
  };
  expect(await page.evaluate(() => window.__hoof.state.wreck?.kicks)).toBe(3);
  await press('secondary');
  await expect(page.locator('.action-pad.secondary')).toHaveAccessibleName(
    /CALL/,
  );
  await press('primary');
  expect(
    await page.evaluate(() => {
      const c = window.__hoof;
      return [c.state.wreck?.abilityReady, c.state.wreck?.kicks, c.held.size];
    }),
  ).toEqual([false, 2, 0]);
  expect(errors).toEqual([]);
});
