import { runwayKeys } from '../../lib/game/session/bindings';
import { expect, openArena, type Page } from './fixtures';

/** Start an unmodified quick run and yield before the starting gun. */
export async function quickCountdown(page: Page) {
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'countdown');
}

/** Holding a key must start the horse moving without another keydown. */
export async function expectGallop(page: Page, taps: number) {
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.taps), {
      timeout: 1900,
    })
    .toBeGreaterThanOrEqual(taps);
}

/** Aim for the centre on the lit pad, allowing a couple of frames for the
 * physical press. At walking pace the post cuts the gold stripe off. */
export async function waitForTakeoff(page: Page) {
  await page.waitForFunction(() => {
    const { phase, speed, x, jump } = window.__hoof.snapshot();
    if (phase === 'landing' || phase === 'results')
      throw Error('Reached the post before the jump cue');
    if (phase !== 'runup' || !jump.ready) return false;
    const aim = Math.min(jump.center - speed * 0.035, jump.end - speed * 0.26);
    return x >= aim && !!document.querySelector('.action-pad.secondary.hot');
  });
}

/** Mash to build speed, then take the advertised jump. Pressing on the
 * first green pixel would deliberately deliver the weakest possible bounce. */
export async function runwayStep(
  page: Page,
  tap: Awaited<ReturnType<typeof nativeActions>>,
  ready: boolean,
) {
  if (ready) await waitForTakeoff(page);
  await tap(ready ? 'jump' : 'run');
}

async function activateSpecial(page: Page, touch: boolean, mouse: boolean) {
  if (touch)
    return page.getByRole('button', { name: /^(YEET|STUNT|SPLAT)$/ }).tap();
  if (mouse) return page.mouse.click(170, 220, { button: 'middle' });
  return page.keyboard.press('ArrowUp');
}

/** Resolve the fixed control locations before play; deliver real device taps promptly. */
export async function nativeActions(page: Page, touch = false, mouse = false) {
  const pads = touch
    ? await Promise.all(
        [0, 1].map(async (slot) => {
          const box = await page.locator('.action-pad').nth(slot).boundingBox();
          if (!box) throw new Error('Control outside viewport');
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }),
      )
    : null;
  async function onLeft(action: 'primary' | 'secondary') {
    const state = await page.evaluate(() => {
      const { phase, launchSpan } = window.__hoof.state;
      return { phase, launchSpan };
    });
    return (action === 'primary') !== runwayKeys(state);
  }
  return async (
    action: 'primary' | 'secondary' | 'special' | 'jump' | 'run',
  ) => {
    if (action === 'special') return activateSpecial(page, touch, mouse);
    // The lit runway positions are known. Avoid spending a second protocol
    // round trip on the narrow physical window before sending the live input.
    const left =
      action === 'jump' || (action !== 'run' && (await onLeft(action)));
    if (pads) {
      const point = pads[left ? 0 : 1];
      if (!point) throw new Error('Missing ' + action + ' control');
      await page.touchscreen.tap(point.x, point.y);
    } else if (mouse) {
      await page.mouse.click(170, 220, { button: left ? 'left' : 'right' });
    } else {
      await page.keyboard.press(left ? 'ArrowLeft' : 'ArrowRight');
    }
  };
}

/** Resume through the pause menu and check that the simulation advances. */
export async function resumePlay(page: Page, frozenTime: number) {
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__hoof.state.time))
    .toBeGreaterThan(frozenTime);
}

/** Home is in the pause menu during play, keeping the active screen quiet. */
export async function returnHome(page: Page) {
  const brand = page.getByRole('button', { name: 'Hoof and Yeet home' });
  if (await brand.isVisible()) await brand.click();
  else {
    const home = page.getByRole('button', { name: 'Home', exact: true });
    if (!(await home.isVisible()))
      await page
        .getByRole('button', { name: 'Pause game', exact: true })
        .click();
    await home.click();
  }
}

// Freeze the display clock. A real input still travels through the controller,
// and we can inspect the exact boundary between a press and the next tick.
export async function frozenRunway(page: Page, version = 11) {
  const errors = await openArena(page);
  await page.evaluate(async (contentVersion) => {
    const c = window.__hoof;
    await c.start('farm');
    c.setExporting(true);
    if (!c.graphics?.ready || !c.run) throw new Error('Course did not load');
    c.run.contentVersion = contentVersion;
    Object.assign(c.state, {
      phase: 'runup',
      contentVersion,
      reactive: true,
      paused: false,
      speed: 240,
      x: 140,
      taps: 0,
    });
    // Exercise timed controls in a reachable window. The archived v10
    // fixture deliberately retains its far-from-the-bed false start.
    if (contentVersion >= 11) c.state.x = c.snapshot().jump.center;
    c.publish();
    await document.fonts.ready;
  }, version);
  await expect(page.locator('.action-pad')).toHaveCount(2);
  return errors;
}

/** Advance a single frozen input tick before reading its resolved action. */
export async function controlTick(page: Page) {
  return page.evaluate(async () => {
    const path = '/lib/game/simulation.ts';
    const { stepGame }: typeof import('../../lib/game/simulation') =
      await import(path);
    const c = window.__hoof;
    stepGame(c.state);
    c.publish();
    return {
      move: c.state.special?.cue?.move,
      held: [...c.held],
      phase: c.state.phase,
      armed: c.state.special?.armedAt !== undefined,
    };
  });
}
