import { test, expect, openArena, smallPhone, type Page } from './fixtures';
import { quickCountdown } from './inputs';
import { MOVES } from '../../lib/game/equipment/second';

async function impact(page: Page, version?: number) {
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.evaluate(async (version) => {
    const c = window.__hoof;
    c.setExporting(true);
    const simPath = '/lib/game/simulation.ts',
      path = '/lib/game/catalogue/crew.ts';
    const { land }: typeof import('../../lib/game/simulation') = await import(
      simPath
    );
    const { boardingOrder }: typeof import('../../lib/game/catalogue/crew') =
      await import(path);
    if (!c.physics || !c.run) throw Error('No active course');
    const s = c.state;
    if (version !== undefined) s.contentVersion = version;
    Object.assign(s, {
      launched: true,
      x: 7587,
      vx: 798,
      vy: 339,
      crew: boardingOrder(s.world, s.seed),
    });
    land(s);
    c.crash = new c.physics(s);
    c.publish();
  }, version);
  return errors;
}

async function pose(
  page: Page,
  move: 'charge' | 'spend' | 'wide' | 'burn' | 'end' | 'stomp',
) {
  await page.evaluate(async (move) => {
    const c = window.__hoof,
      w = c.crash,
      s = c.state;
    if (!w) throw Error('No wreck');
    const simPath = '/lib/game/simulation.ts',
      path = '/lib/game/catalogue/encores/banking.ts';
    const {
      applyCrashFrame,
      STEP,
    }: typeof import('../../lib/game/simulation') = await import(simPath);
    const { aimAt }: typeof import('../../lib/game/catalogue/encores/banking') =
      await import(path);
    const before = w.snapshot().show?.bank;
    if (!before) throw Error('The active course needs the bounce rules');
    const until =
      move === 'charge'
        ? aimAt(before)
        : move === 'stomp'
          ? 22
          : w.elapsed + 0.21;
    if (move !== 'wide' && move !== 'end') {
      for (let tick = 0; tick < 22 / STEP && w.elapsed < until - 1e-8; tick++) {
        // The last piano waits for the roll to slow. Check the actual shoe cue.
        if (move === 'stomp' && w.elapsed >= 13 && w.snapshot().show?.stomp)
          break;
        w.step(STEP);
        w.drain();
        s.time += STEP;
      }
    }
    applyCrashFrame(s, w.snapshot());
    if (move === 'wide') {
      s.distance = 2713.6;
      s.havoc = 31200;
    }
    if (move === 'end') {
      s.phase = 'results';
      c.screen = 'results';
      const show = s.wreck?.show;
      if (!show) throw Error('Missing score');
      show.bounces = show.perfect = 10;
      show.bank = {
        turn: 10,
        untimed: true,
        encore: true,
        state: 'banked',
        paid: 26000,
        pot: 0,
      };
      s.routine = undefined;
    }
    c.publish();
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    c.renderer.draw(s, 0, s.time);
  }, move);
}

async function receipt(page: Page, touch: boolean, tally: string | RegExp) {
  const press = touch ? 'tap' : 'click';
  const details = page.getByRole('region', { name: 'Run so far' });
  await expect(page.locator('.sprint')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause game' })[press]();
  const count = details.locator('.sprint > small');
  await expect(count).toBeVisible();
  await expect(count).toHaveText(tally, { useInnerText: true });
  await page.getByRole('button', { name: 'RESUME', exact: true })[press]();
  await expect(details).toHaveCount(0);
}

test('an earlier course keeps its paid burst and the last bounce spends the rest', async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith('phone');
  const errors = await impact(page, 9);
  const rail = page.locator('.action-pad.primary'),
    cash = page.locator('.action-pad.secondary');
  async function tap(selector: string) {
    const target = page.locator(selector);
    if (touch) await target.tap();
    else await target.click();
  }
  await pose(page, 'charge');
  await expect(rail).toBeEnabled();
  await receipt(page, touch, /0★$/);
  const prompt = page.locator('.field-prompt');
  if (touch) await expect(prompt).toBeHidden();
  else await expect(prompt).toHaveText('Press ← / A');
  await expect(page.locator('.bank-rail,.field-meter,.pad-clock')).toHaveCount(
    0,
  );
  await tap('.action-pad.primary');
  await expect(cash).toBeDisabled();
  await pose(page, 'spend');
  await expect(cash).toBeEnabled();
  if (touch) await expect(prompt).toBeHidden();
  else await expect(prompt).toHaveText('Press → / D');
  await tap('.action-pad.secondary');
  await pose(page, 'burn');
  expect(
    await page.evaluate(() => {
      const c = window.__hoof;
      return [
        c.renderer.jet?.view.visible,
        c.state.wreck?.show?.bank?.boosts?.length,
        c.state.wreck?.show?.bank?.state,
      ];
    }),
  ).toEqual([true, 1, 'live']);
  for (let i = 1; i < 10; i++) {
    await pose(page, 'charge');
    await expect(rail).toBeEnabled();
    if (i === 1 && !touch) await page.keyboard.press('ArrowLeft');
    else await tap('.action-pad.primary');
  }
  await expect(rail).toHaveAccessibleName('FULL TILT');
  expect(
    await page.evaluate(() => {
      const bank = window.__hoof.state.wreck?.show?.bank;
      return [bank?.boosts?.length, bank?.turn, window.__hoof.held.size];
    }),
  ).toEqual([3, 10, 0]);
  await expect(rail).toBeDisabled();
  await expect(cash).toBeDisabled();
  await expect(page.locator('.pad-clock')).toHaveCount(0);
  await expect(page.locator('.bank-field,.field-signal')).toHaveCount(0);
  await pose(page, 'stomp');
  await expect(page.locator('.field-prompt')).toBeHidden();
  expect(
    await page.evaluate(() => !!window.__hoof.state.wreck?.show?.stomp),
  ).toBe(true);
  expect(errors).toEqual([]);
});

async function moveRows(page: Page) {
  return page.locator('.action-pad .pad-label b').evaluateAll((rows) =>
    rows.map((row) => {
      const icon = row.querySelector('.pad-icon')?.getBoundingClientRect();
      const pad = row.closest('button')?.getBoundingClientRect();
      const note = row.parentElement?.querySelector('small');
      const inside = (r: DOMRect) =>
        pad &&
        r.left >= pad.left &&
        r.right <= pad.right &&
        r.top >= pad.top &&
        r.bottom <= pad.bottom;
      const rect = row.getBoundingClientRect();
      const visible =
        icon &&
        icon.width > 0 &&
        inside(rect) &&
        note &&
        getComputedStyle(note).clipPath === 'none' &&
        note.offsetHeight >= 10 &&
        note.offsetWidth >= 40 &&
        inside(note.getBoundingClientRect());
      return {
        name: row.textContent,
        selected: row.getAttribute('data-selected') === 'true',
        slot: visible ? [rect.x, rect.y, rect.width, rect.height] : null,
      };
    }),
  );
}

test('both verbs stay put through real taps, including after the tenth bounce until the shoe', async ({
  page,
}, info) => {
  await smallPhone(page, info.project.name);
  const errors = await impact(page);
  const touch = info.project.name.startsWith('phone');
  const left = page.locator('.action-pad.primary');
  const right = page.locator('.action-pad.secondary');
  const press = (pad: typeof left) => (touch ? pad.tap() : pad.click());
  const name =
    MOVES[await page.evaluate(() => window.__hoof.state.ability)].ground;
  const pair = ['BOUNCE', 'PUNCH', name, 'FART'];
  await pose(page, 'charge');
  await expect(left).toHaveAccessibleName('BOUNCE');
  await expect(right).toHaveAccessibleName('FART');
  await expect(right).toHaveAccessibleDescription('Summon a demon');
  const ready = await moveRows(page);
  expect(ready.map((row) => row.name)).toEqual(pair);
  expect.soft(ready.map((row) => row.slot)).not.toContain(null);
  expect(ready.filter((row) => row.selected).map((row) => row.name)).toEqual([
    'BOUNCE',
    'FART',
  ]);
  await receipt(page, touch, '0/10 bounces');
  await expect(left.locator('.pad-label small')).toHaveText('0 / 10 · Go!');
  await press(left);
  await expect(left).toHaveAccessibleName('PUNCH');
  await expect(left).toHaveAccessibleDescription('Uppercut!');
  await pose(page, 'spend');
  await expect(right).toHaveAccessibleName(name);
  await expect(right.locator('.pad-label small')).toHaveText(
    /\+[\d,]+ & speed/,
  );
  const earned = await moveRows(page);
  expect(earned).toEqual(
    ready.map((row) => ({ ...row, selected: !row.selected })),
  );
  await receipt(page, touch, '1/10 bounces');
  await press(right);
  await pose(page, 'burn');
  await press(left);
  await press(right);
  expect(
    await page.evaluate(() => {
      const show = window.__hoof.state.wreck?.show;
      return [
        show?.bounces,
        show?.bank?.boosts?.length,
        show?.antics?.punches,
        show?.antics?.farts,
      ];
    }),
  ).toEqual([1, 1, 1, 1]);
  for (let i = 1; i < 10; i++) {
    await pose(page, 'charge');
    if (i === 5 || i === 9) {
      const fire = i + ' / 10 · + BOOST!';
      await expect(left).toHaveAccessibleDescription(fire);
      await expect(left.locator('.pad-label small')).toHaveText(fire);
    }
    await press(left);
  }
  await expect(left).toHaveAccessibleName('PUNCH');
  await expect(right).toHaveAccessibleName('FART');
  await receipt(page, touch, '10/10 bounces');
  await pose(page, 'burn');
  await press(left);
  await press(right);
  await expect(page.locator('.field-prompt')).toBeHidden();
  await expect(page.locator('.pad-clock,.bank-field')).toHaveCount(0);
  await pose(page, 'stomp');
  await expect(page.locator('.last-bow')).toBeVisible();
  expect(
    await page.evaluate(() => window.__hoof.state.wreck?.show?.bounces),
  ).toBe(10);
  expect(errors).toEqual([]);
});

test('high scores never displace the next phone target or clip the reward and its lesson', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await impact(page);
  await pose(page, 'charge');
  const hud = page.locator('.hud');
  const start = await hud.boundingBox();
  if (!start) throw Error('missing hud');
  await pose(page, 'wide');
  await expect(hud.locator('.metres:only-child')).toHaveText('2713.6 m');
  expect(await hud.boundingBox()).toEqual(start);
  const power = await page.evaluate(() => window.__hoof.state.ability);
  await pose(page, 'end');
  await expect(page.locator('.landing-lesson strong')).toHaveText(
    '+26,000 ' + MOVES[power].ground,
  );
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [568, 320],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.locator('.result-content').evaluate((area) => {
            const lesson = area.querySelector('.landing-lesson');
            if (!lesson) return false;
            const parent = lesson.parentElement;
            if (!parent) return false;
            const box = lesson.getBoundingClientRect(),
              clip = parent.getBoundingClientRect();
            return (
              box.right <= clip.right + 1 &&
              box.left >= clip.left - 1 &&
              area.scrollWidth <= area.clientWidth + 1 &&
              lesson.scrollWidth <= lesson.clientWidth + 1
            );
          }),
        { timeout: 1800, message: width + '×' + height },
      )
      .toEqual(true);
  }
  expect(errors).toEqual([]);
});

test('the paused Quick tally compares only scores earned under matching rules', async ({
  page,
}) => {
  const errors = await impact(page);
  await page.evaluate(() => {
    const c = window.__hoof;
    c.save.bestQuick = 999999;
    c.publish();
  });
  await pose(page, 'wide');
  const tally = page.getByRole('group', { name: 'Quick Play score' });
  await expect(tally).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(tally).toBeVisible();
  await expect(tally.locator('strong')).toHaveText('58,336');
  await expect(tally).toContainText('Best 999,999');
  await page.evaluate(() => {
    const c = window.__hoof;
    if (!c.run) throw Error('Missing Quick score');
    c.state.contentVersion = c.run.contentVersion = 9;
    c.publish();
  });
  await expect(tally.locator('small')).toHaveText('10 pts / m');
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await expect(tally).toHaveCount(0);
  expect(errors).toEqual([]);
});
