import { expect, openArena, test } from './fixtures';
import { GOLD_QUALITY } from '../../lib/game/catalogue/encores/runway';
import { nativeActions, quickCountdown, waitForTakeoff } from './inputs';
import { location } from './result-field';

for (const first of ['JUMP', 'RUN']) {
  test(`a v10 invitation still guides two thumbs with ${first} touching down first`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'phone-landscape');
    await page.setViewportSize({ width: 375, height: 667 });
    const errors = await openArena(
      page,
      '/?v=10&mode=quick&seed=17&world=farm',
    );
    await page
      .getByRole('button', { name: 'Play Borrowed Farm', exact: true })
      .click();
    await page.waitForFunction(() => window.__hoof.state.phase === 'countdown');
    expect(await page.evaluate(() => window.__hoof.state.contentVersion)).toBe(
      10,
    );
    await expect(page.locator('.special-pad,.pad-clock')).toHaveCount(0);
    const pads = page.locator('.action-pad');
    const fingers = await pads.evaluateAll((buttons) =>
      buttons.map((button, i) => {
        const b = button.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: i + 1 };
      }),
    );
    await expect(pads.first()).toHaveAccessibleName('JUMP');
    await expect(pads.last()).toHaveAccessibleName('RUN');
    if (first === 'RUN') fingers.reverse();
    const session = await page.context().newCDPSession(page);
    try {
      await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: fingers.slice(0, 1),
      });
      await page.waitForFunction((first) => {
        const c = window.__hoof;
        // Let the first thumb actually start the hop before inspecting
        // its short rescue window, even on a heavily loaded runner.
        if (
          first === 'JUMP' &&
          (c.state.phase !== 'approach' || c.state.phaseTime <= 0.06)
        )
          return false;
        if (first === 'RUN' && !c.state.taps) return false;
        c.setExporting(true);
        return true;
      }, first);
      const other = await pads
        .nth(first === 'JUMP' ? 1 : 0)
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
      await page.evaluate(() => window.__hoof.setExporting(false));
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

test('the jump dial gives way to two live vault controls and then the real wings', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  const press = await nativeActions(page, !!info.project.use.hasTouch);
  const state = await page.evaluateHandle(() => window.__hoof.state);
  await page.waitForFunction((s) => s.phase === 'runup', state);
  // Some trampolines bite with the very sounds that are counted below.
  await state.evaluate((s) => Object.assign(s.bill ?? {}, { mouth: 'toilet' }));
  const hud = page.locator('.hud');
  await expect(hud).toBeEmpty();
  await expect(page.locator('.action-pad.secondary .pad-clock')).toBeVisible();
  await press('run');
  await waitForTakeoff(page);
  await press('jump');
  // The jump runs on the real clock. Pin its two short poses while the
  // browser inspects the controls so a slow runner cannot skip the vault.
  const steps = await state.evaluate((s) => {
    if (s.phase !== 'approach' || s.launchSpan === undefined)
      throw Error('Missed the jump window');
    window.__hoof.setExporting(true);
    return s.taps;
  });
  expect(steps).toBeGreaterThanOrEqual(1);
  await expect(page.locator('.pad-clock')).toHaveCount(0);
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
  await page.evaluate(() => window.__hoof.setExporting(false));
  await page.waitForFunction((s) => {
    if (s.phase !== 'compression' || s.phaseTime < 0.16) return false;
    window.__hoof.setExporting(true);
    return true;
  }, state);
  await press('primary');
  await press('secondary');
  await page.evaluate(() => window.__hoof.setExporting(false));
  await page.waitForFunction((s) => s.phase === 'flight', state);
  await expect(hud.locator('.metres:only-child')).toHaveText(/^\d+\.\d m$/);
  const result = await page.evaluate(() => {
    const c = window.__hoof,
      s = c.state;
    return {
      bucks: s.vault?.bucks,
      bites: s.vault?.bites,
      quality: s.quality,
      error: s.takeoffError,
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
  if (result.error === undefined) throw Error('Missed the trampoline');
  const grade =
    result.quality >= GOLD_QUALITY
      ? 'BULLSEYE'
      : result.error < 0
        ? 'EARLY'
        : 'LATE';
  expect(result.words).toContain(grade);
  expect(result.words).toMatch(/\w+ .+ (BULLSEYE|EARLY|LATE) \d+%/);
  expect(errors).toEqual([]);
});

test('Pause and Resume wait for a second thumb to lift inside while Run stays held', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'phone-landscape',
    'Requires native CDP touch',
  );
  const errors = await openArena(page);
  await page.evaluate(async () => window.__hoof.start('farm'));
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  await page.evaluate(() => window.__hoof.setExporting(true));
  const session = await page.context().newCDPSession(page);
  const run = { ...(await location(page, /^RUN$/)), id: 1 };
  const pause = { ...(await location(page, /^Pause game$/)), id: 2 };
  const away = { ...pause, x: pause.x - 60 };
  const inside = { ...pause, id: 3, x: pause.x - 4 };
  const state = () =>
    page.evaluate(() => {
      const c = window.__hoof;
      return { paused: c.state.paused, held: c.held.size, taps: c.state.taps };
    });
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    ...touchPoints: (typeof run)[]
  ) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  try {
    await send('touchStart', pause);
    await send('touchCancel');
    expect(await state()).toEqual({ paused: false, held: 0, taps: 0 });
    await send('touchStart', run);
    await send('touchStart', run, pause);
    await send('touchMove', run, away);
    await send('touchEnd', away);
    expect(await state()).toEqual({ paused: false, held: 1, taps: 1 });
    await send('touchStart', run, inside);
    expect(await state()).toEqual({ paused: false, held: 1, taps: 1 });
    const drift = { ...inside, y: inside.y + 5 };
    await send('touchMove', run, drift);
    await send('touchEnd', drift);
    expect(await state()).toEqual({ paused: true, held: 0, taps: 1 });
    await expect(page.locator('[data-resume]')).toBeFocused();
    const resume = { ...(await location(page, /^RESUME$/)), id: 4 };
    const outside = { ...resume, y: resume.y + 60 };
    await send('touchStart', run, resume);
    await send('touchMove', run, outside);
    await send('touchEnd', outside);
    expect(await state()).toEqual({ paused: true, held: 0, taps: 1 });
    const back = { ...resume, id: 5 };
    await send('touchStart', run, back);
    expect(await state()).toEqual({ paused: true, held: 0, taps: 1 });
    await send('touchEnd', back);
    expect(await state()).toEqual({ paused: false, held: 0, taps: 1 });

    // A second tap at Resume's old spot would hit the left half of the field.
    const repeat = { ...resume, id: 6 };
    await send('touchStart', run, repeat);
    await send('touchEnd', repeat);
    expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('runup');
    await send('touchEnd');
    await page.touchscreen.tap(pause.x, pause.y);
    await expect(page.locator('[data-resume]')).toBeFocused();
    await send('touchStart', resume);
    await send('touchCancel');
    expect(await state()).toEqual({ paused: true, held: 0, taps: 1 });
    await page.locator('[data-resume]').tap();
    expect(await state()).toEqual({ paused: false, held: 0, taps: 1 });
    expect(errors).toEqual([]);
  } finally {
    await session.detach();
  }
});
