import type { WebGLRenderer } from 'pixi.js';
import { expect, openArena, test, type Page } from './fixtures';
import { waitForTakeoff, quickCountdown, resumePlay } from './inputs';
import { course, location, stage } from './result-field';
import { quiet } from '../../lib/game/catalogue/encores/antics';
import { TRACK } from '../../lib/game/simulation';

async function begin(page: Page, assisted = true) {
  await openArena(page);
  await page.evaluate((enabled) => {
    window.__hoof.setPreference('assisted', enabled);
  }, assisted);
  await quickCountdown(page);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
}

async function centre(page: Page, target: string) {
  const box = await page.locator(target).boundingBox();
  if (!box) throw new Error(`Missing input target ${target}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('left click jumps while the right mouse button holds Run on either surface', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Requires a physical mouse');
  for (const target of ['canvas', '.action-pad.primary']) {
    await begin(page);
    const point = await centre(page, target);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down({ button: 'right' });
    await page.waitForFunction(() => window.__hoof.state.taps >= 3);
    await waitForTakeoff(page);
    await page.mouse.down({ button: 'left' });
    await page.waitForFunction(() =>
      window.__hoof.recordedEvents.some((e) => e.kind === 'jump'),
    );
    expect(await page.evaluate(() => window.__hoof.state.phase)).toBe(
      'approach',
    );
    expect(
      await page.evaluate(() => window.__hoof.state.launchSpan),
    ).toBeGreaterThanOrEqual(TRACK.width / 2);
    await page.mouse.up({ button: 'right' });
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...window.__hoof.held].some((key) => key.endsWith('-primary')),
        ),
      )
      .toBe(false);
    await page.mouse.up({ button: 'left' });
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([]);
  }
});

test('a right click starts Run and a middle click arms YEET on the same button', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Requires a physical mouse');
  await begin(page, false);
  const { x, y } = await centre(page, '.action-pad.primary');
  await page.mouse.click(x, y, { button: 'right' });
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('runup');
  await waitForTakeoff(page);
  await page.mouse.click(x, y, { button: 'middle' });
  await page.waitForFunction(() => window.__hoof.state.phase === 'approach');
  expect(
    await page.evaluate(() => window.__hoof.state.special?.armedAt),
  ).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(1);
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  expect(
    await page.evaluate(() => window.__hoof.state.special?.cue?.stage),
  ).toBe('spring');
});

test('a capture request ignored by the device gives one tap without leaving assisted Run stuck', async ({
  page,
}) => {
  await begin(page);
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('Missing field');
    canvas.setPointerCapture = () => {};
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerType: 'touch',
        pointerId: 17,
        button: 0,
        buttons: 1,
        clientX: canvas.getBoundingClientRect().right - 10,
      }),
    );
    return { taps: window.__hoof.state.taps, held: [...window.__hoof.held] };
  });
  expect(result).toEqual({ taps: 1, held: [] });
});

test('double tapping Resume neither starts a run nor jumps, and the next field tap works', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('phone'), 'Requires touch');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page, false);
  const resume = async (offset: number) => {
    await page.getByRole('button', { name: 'Pause game' }).tap();
    const { x, y } = await centre(page, '.pause-card .arcade-button');
    const tap = (drift = 0) => page.touchscreen.tap(x + offset + drift, y);
    await tap();
    return tap;
  };
  const right = await resume(40);
  await right(2);
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(0);
  await right();
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(1);

  const nearby = await resume(40);
  await nearby(16);
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(2);

  const left = await resume(-40);
  await left();
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('runup');
  await left();
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('approach');
});

test('holding Escape cannot dismiss Pause and a bound P remains reserved for Run', async ({
  page,
}) => {
  await openArena(page);
  await page.evaluate(() =>
    window.__hoof.setPreference('secondaryKey', 'KeyP'),
  );
  await quickCountdown(page);
  await page.keyboard.down('Escape');
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeFocused();
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('p');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(resume).toHaveCount(0);
  await page.keyboard.down('p');
  await page.waitForFunction(() => window.__hoof.state.taps >= 3);
  await page.keyboard.up('p');
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('runup');
});

test('keyboard activation of Pause waits for a fresh Enter before accepting Resume', async ({
  page,
}) => {
  await openArena(page);
  await quickCountdown(page);
  await page.getByRole('button', { name: 'Pause game' }).focus();
  await page.keyboard.down('Enter');
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await expect(resume).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(resume).toHaveCount(0);
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(false);
});

test('field shortcuts still work after tabbing onto the live controls', async ({
  page,
}) => {
  await begin(page);
  const pause = page.getByRole('button', { name: 'Pause game' });
  const resume = page.getByRole('button', { name: 'RESUME', exact: true });
  await page.locator('canvas').focus();
  await page.keyboard.press('Tab');
  await expect(pause).toBeFocused();
  await page.keyboard.press('p');
  await expect(resume).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(resume).toHaveCount(0);
  const run = page.locator('.action-pad.primary');
  await run.focus();
  // Count the two shortcuts independently of auto-gallop on a slow frame.
  await page.evaluate(() => window.__hoof.setExporting(true));
  await page.keyboard.press('d');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(2);
  await page.evaluate(() => window.__hoof.setExporting(false));
  await page.keyboard.press('Escape');
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(resume).toHaveCount(0);
  await page.locator('.action-pad.secondary').focus();
  await page.keyboard.down('d');
  await waitForTakeoff(page);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.up('d');
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  await run.focus();
  await page.keyboard.press('d');
  await page.waitForFunction(() => window.__hoof.state.flips > 0);
});

test('graphics loss keeps remapping in front until Settings closes', async ({
  page,
}) => {
  await begin(page);
  await page.getByRole('button', { name: 'Pause game' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const remap = page.locator('.remap-buttons button').first();
  await remap.click();
  await expect(remap).toBeFocused();
  const frozen = await page.evaluate(() => {
    const c = window.__hoof;
    const loss = (c.renderer.app.renderer as WebGLRenderer).gl.getExtension(
      'WEBGL_lose_context',
    );
    if (!loss) return null;
    window.__contextLoss = loss;
    loss.loseContext();
    return c.state.time;
  });
  test.skip(frozen === null, 'Browser has no context loss extension');
  await page.waitForFunction(() => window.__hoof.graphicsLost);
  await expect(remap).toBeFocused();
  await page.keyboard.press('Space');
  await expect(remap.locator('kbd')).toHaveText('Space');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  const retry = page.getByRole('button', { name: 'RELOAD GAME' });
  await expect(retry).toBeFocused();
  await page.evaluate(() => window.__contextLoss.restoreContext());
  await expect(retry).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'RESUME', exact: true }),
  ).toBeFocused();
  expect(await page.evaluate(() => window.__hoof.state.time)).toBe(frozen);
  await resumePlay(page, frozen!);
});

async function holdAcross(
  page: Page,
  contacts: { x: number; y: number }[],
  transition: () => Promise<void>,
) {
  const session = await page.context().newCDPSession(page);
  const points = contacts.map((point, i) => ({ ...point, id: i + 1 }));
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points,
    });
    // The first finger drifts, the other stays still. Its button can
    // disappear before capture even starts, without a lost capture event.
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points.map((p) =>
        p.id === 1 ? { ...p, x: p.x + 3, y: p.y - 2 } : p,
      ),
    });
    await transition();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await session.detach();
  }
}

test('a touch interrupted by Pause cannot discard the attempt on release', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('phone'), 'Requires native touch');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await begin(page);
  await page.evaluate(() => window.__hoof.setExporting(true));
  await page.keyboard.press('Escape');
  const home = page.getByRole('button', { name: 'Home', exact: true });
  await expect(home).toBeVisible();
  const point = await location(page, /^Home$/);
  await page.keyboard.press('Escape');
  await expect(home).toHaveCount(0);
  if (info.project.name === 'phone') {
    // WebKit exposes a complete tap. Interrupt it before the synthetic
    // mouse click, which has a different pointer ID from the touch.
    await page.locator('canvas').evaluate((field) => {
      field.addEventListener(
        'pointerdown',
        () => queueMicrotask(() => window.__hoof.pause(true)),
        { once: true },
      );
    });
    await page.touchscreen.tap(point.x, point.y);
  } else
    await holdAcross(page, [point], async () => {
      expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([
        expect.stringMatching(/^field-/),
      ]);
      await page.keyboard.press('Escape');
      await expect(home).toBeVisible();
    });
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('game');
  await expect(page.locator('[data-resume]')).toBeFocused();
  await page.touchscreen.tap(point.x, point.y);
  await expect(page.locator('.arena.screen-home')).toBeVisible();
});

test('a last Pause press cannot focus or click Settings when the score arrives', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'phone-landscape',
    'Requires native CDP touch',
  );
  const errors = await course(page);
  await stage(page, false);
  const point = await location(page, /^Pause game$/);
  await holdAcross(page, [point], () => stage(page, true));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Settings and hats' }),
  ).not.toBeFocused();
  await page.touchscreen.tap(point.x, point.y);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the shoe releases both retired pads without dropping a held key', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'phone-landscape',
    'Requires native CDP touch',
  );
  const errors = await course(page);
  await page.evaluate((hands) => {
    const wreck = window.__hoof.state.wreck;
    if (!wreck?.show) throw Error('Missing pile');
    wreck.show.antics = hands;
    wreck.settled = false;
  }, quiet);
  await stage(page, false);
  const points = [
    await location(page, /^PUNCH$/),
    await location(page, /^FART$/),
  ];
  await holdAcross(page, points, async () => {
    expect(await page.evaluate(() => window.__hoof.held.size)).toBe(2);
    await page.evaluate(() => {
      const c = window.__hoof;
      if (!c.state.wreck) throw Error('Missing pile');
      c.state.wreck.settled = true;
      c.publish();
    });
    await expect(page.locator('.action-pad')).toHaveCount(0);
    await page.keyboard.down('ArrowLeft');
  });
  expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([
    'ArrowLeft',
  ]);
  await page.keyboard.up('ArrowLeft');
  expect(errors).toEqual([]);
});
