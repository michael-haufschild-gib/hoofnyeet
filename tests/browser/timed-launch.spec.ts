import { AIR_TIME } from '../../lib/game/data/takeoff';
import { TRACK } from '../../lib/game/simulation';
import { expect, openArena, test, type Page } from './fixtures';
import { nativeActions, quickCountdown, waitForTakeoff } from './inputs';
import { location } from './result-field';

async function controls(page: Page, project: string) {
  const touch = project.startsWith('phone');
  const tap = await nativeActions(page, touch, project === 'firefox');
  const middle = await location(page, /^YEET$/);
  const yeet = () => {
    if (touch) return page.touchscreen.tap(middle.x, middle.y);
    if (project === 'chromium') return page.keyboard.press('w');
    return tap('special');
  };
  return { tap, yeet };
}

test('an early leap hits the dirt even with a second press, then a timed YEET fires once on the retry', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  const { tap, yeet } = await controls(page, info.project.name);
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const jumpFirst = ['chromium', 'phone'].includes(info.project.name);
  if (jumpFirst) await tap('jump');
  else {
    await tap('run');
    await yeet();
  }
  await page.waitForFunction(() => window.__hoof.state.phase === 'approach');
  const taps = await page.evaluate(() => window.__hoof.state.taps);
  if (jumpFirst) expect(taps).toBe(0);
  else expect(taps).toBeGreaterThan(0);
  // v10 allowed RUN to redirect a false start. The new course is ballistic.
  await tap('run');
  await expect(page.locator('.special-pad, .pad-clock')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'False start' })).toBeVisible();
  await page.waitForFunction(() => window.__hoof.screen === 'results');
  const miss = await page.evaluate(() => {
    const { state: s, frames, recordedEvents } = window.__hoof;
    return {
      miss: s.jumpMiss,
      taps: s.taps,
      x: s.impactX,
      distance: s.distance,
      jumps: recordedEvents.filter((e) => e.kind === 'jump').length,
      touchdown: recordedEvents.some((e) => e.kind === 'land'),
      saved: frames.some((f) => !!(f.savedHop || f.vault || f.launchSpan)),
      fired: frames.some((f) => !!f.special?.cue || f.launched),
      wreck: !!s.wreck,
    };
  });
  expect(miss).toMatchObject({
    miss: 'early',
    taps,
    distance: 0,
    jumps: 1,
    touchdown: true,
    saved: false,
    fired: false,
    wreck: true,
  });
  expect(miss.x).toBeLessThan(TRACK.trampoline - TRACK.width / 2);
  await expect(page.locator('.retry-tip')).toContainText(
    jumpFirst ? /RUN first.*green/i : /Wait for green.*JUMP or YEET/i,
  );

  await page.getByRole('button', { name: 'AGAIN', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const trick = await page.locator('.special-pad').getAttribute('data-move');
  for (let i = 0; i < 10; i++) await tap('run');
  await waitForTakeoff(page);
  await yeet();
  await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
  const hit = await page.evaluate(() => {
    const { state: s, recordedEvents, playInput } = window.__hoof;
    return {
      playInput,
      cue: s.special?.cue,
      use: s.special?.use,
      span: s.launchSpan,
      speed: s.speed,
      error: s.takeoffError,
      quality: s.quality,
      jumps: recordedEvents.filter((e) => e.kind === 'jump').length,
      bounces: recordedEvents.filter((e) => e.kind === 'bounce').length,
    };
  });
  const device = info.project.use.hasTouch
    ? 'touch'
    : info.project.name === 'firefox'
      ? 'mouse'
      : 'keyboard';
  expect(hit).toMatchObject({
    playInput: device,
    cue: { stage: 'spring', move: Number(trick) },
    use: 1,
    jumps: 1,
    bounces: 1,
  });
  if (hit.span === undefined) throw Error('Missing successful jump');
  const dx = hit.speed * AIR_TIME - hit.span;
  expect(hit.error).toBeCloseTo(dx, 5);
  expect(hit.quality).toBeCloseTo(1 - Math.abs(dx) / (TRACK.width / 2), 5);
  await expect(page.locator('.special-pad')).toHaveAccessibleName('STUNT');
  expect(errors).toEqual([]);
});
