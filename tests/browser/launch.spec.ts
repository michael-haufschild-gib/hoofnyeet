import { expect, openArena, test } from './fixtures';
import { nativeActions, quickCountdown } from './inputs';

for (const first of ['JUMP', 'RUN']) {
  test(`two thumbs launch together with ${first} touching down first`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'phone-landscape');
    await page.setViewportSize({ width: 375, height: 667 });
    const errors = await openArena(page);
    await quickCountdown(page);
    const pads = page.locator('.action-pad');
    const fingers = await pads.evaluateAll((buttons) =>
      buttons.map((button, i) => {
        const b = button.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: i + 1 };
      }),
    );
    if (first === 'JUMP') fingers.reverse();
    const session = await page.context().newCDPSession(page);
    try {
      await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: fingers.slice(0, 1),
      });
      if (first === 'JUMP')
        await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.06);
      const other = await pads
        .nth(first === 'JUMP' ? 0 : 1)
        .evaluate((pad) => ({
          name: pad.getAttribute('aria-label'),
          enabled: !pad.matches(':disabled'),
        }));
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: fingers,
      });
      expect(await page.evaluate(() => window.__hoof.held.size)).toBe(2);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      expect(other).toEqual({
        name: first === 'JUMP' ? 'RUN' : 'JUMP',
        enabled: true,
      });
      await expect(pads.first()).toHaveAccessibleName('BUCK');
      await expect(pads.last()).toHaveAccessibleName('BITE');
      await page.waitForFunction(() => window.__hoof.state.phase === 'flight');
      const result = await page.evaluate(() => {
        const { state: s, held, recordedEvents } = window.__hoof;
        return {
          held: held.size,
          jumps: recordedEvents.filter((e) => e.kind === 'jump').length,
          taps: s.taps,
          powers: !!s.vault,
          wings: s.flaps === s.maxFlaps,
          quality: s.quality,
        };
      });
      expect(result.taps).toBeGreaterThanOrEqual(1);
      if (first === 'JUMP') expect(result.taps).toBe(1);
      expect(result).toMatchObject({
        held: 0,
        jumps: 1,
        powers: false,
        wings: true,
        quality: 1,
      });
      expect(errors).toEqual([]);
    } finally {
      await session.detach();
    }
  });
}

test('two thumbs stay live from RUN to the real wings without a launch meter', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  const press = await nativeActions(page, !!info.project.use.hasTouch);
  const state = await page.evaluateHandle(() => window.__hoof.state);
  await page.waitForFunction((s) => s.phase === 'runup', state);
  const hud = page.locator('.hud');
  await expect(hud).toBeEmpty();
  await press('primary');
  await press('secondary');
  // A held RUN can earn another stride before the keyboard sends keyup.
  const steps = await state.evaluate((s) => s.taps);
  expect(steps).toBeGreaterThanOrEqual(1);
  expect(await page.locator('.hud meter').count()).toBe(0);
  const names = await page
    .locator('.action-pad')
    .evaluateAll((pads) =>
      pads.map((p) => [
        p.getAttribute('aria-label'),
        p.matches(':disabled'),
        !!p.querySelector('progress,[role="meter"]'),
      ]),
    );
  expect(names).toEqual([
    ['BUCK', false, false],
    ['BITE', false, false],
  ]);
  await press('primary');
  await press('secondary');
  await page.waitForFunction((s) => !!s.vault?.bucks && !!s.vault.bites, state);
  const antics = page.getByRole('group', { name: 'Launch antics' });
  await expect(antics).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(antics.locator('strong')).toHaveText(['Bucks 1', 'Bites 1']);
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await expect(antics).toHaveCount(0);
  await page.waitForFunction((s) => s.phase === 'compression', state);
  await press('primary');
  await press('secondary');
  await page.waitForFunction((s) => s.phase === 'flight', state);
  await expect(hud.locator('.metres:only-child')).toHaveText(/^\d+\.\d m$/);
  const result = await page.evaluate(() => {
    const c = window.__hoof,
      s = c.state;
    return {
      bucks: s.vault?.bucks,
      bites: s.vault?.bites,
      taps: s.taps,
      intact: s.flaps === s.maxFlaps,
      notes: c.recordedEvents
        .filter((e) => e.sound === 'mule-bell' || e.sound === 'teethchomp')
        .map((e) => e.sound),
      words: c.renderer.cast.overlay
        .getChildByLabel('spring-mark')
        ?.children.map((c) => ('text' in c ? c.text : ''))
        .join(' '),
    };
  });
  expect(result).toMatchObject({
    bucks: 2,
    bites: 2,
    taps: steps,
    intact: true,
  });
  expect(result.notes).toEqual([
    'mule-bell',
    'teethchomp',
    'mule-bell',
    'teethchomp',
  ]);
  expect(result.words).toMatch(/\w/);
  expect(result.words).not.toMatch(/BULLSEYE|EARLY|LATE|%/);
  expect(errors).toEqual([]);
});
