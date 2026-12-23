import { test, expect, openArena, type Page } from './fixtures';
import { challengeUrl, newRun } from '../../lib/game/run';
import { FREE_PERKS, QuickDeck } from '../../lib/game/catalogue/quick-play';
import { casting } from '../../lib/game/acts/casting';
import {
  RELICS,
  WORLDS,
  relicArt,
  relicById,
  worldById,
} from '../../lib/game/content';

test.use({ preload: false });

async function dealt(page: Page) {
  await page.waitForFunction(
    () => window.__hoof.screen === 'game' && window.__hoof.ready,
  );
  return page.evaluate(() => {
    const { state, run, save } = window.__hoof;
    return {
      mode: run!.mode,
      target: run!.target ?? null,
      world: state.world,
      seed: run!.seed,
      contentVersion: run!.contentVersion,
      gear: state.equipment,
      cast: state.bill,
      unlocked: save.unlocked,
    };
  });
}

async function clearTarget(page: Page, selector: string) {
  const ok = await page.locator(selector).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return {
      owns: el.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ),
      ),
      fits:
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= innerHeight &&
        rect.right <= innerWidth,
      cropped: el.scrollWidth > el.clientWidth + 1,
      height: rect.height,
    };
  });
  expect(ok.owns, selector).toBe(true);
  expect(ok.fits, selector).toBe(true);
  expect(ok.cropped, selector).toBe(false);
  expect(ok.height, selector).toBeGreaterThanOrEqual(40);
}

test('title dice, pause, same kit and new kit are playable with native controls', async ({
  page,
}, info) => {
  const requests = new Set<string>();
  page.on('request', (r) => {
    const name = new URL(r.url()).pathname;
    if (name.startsWith('/arcade/gear/')) requests.add(name);
  });
  const errors = await openArena(page);
  const touch = info.project.name.startsWith('phone');
  const press = async (name: string) => {
    const b = page.getByRole('button', { name, exact: true });
    if (touch) await b.tap();
    else await b.click();
  };
  const unlocked = await page.evaluate(() => window.__hoof.save.unlocked);
  await clearTarget(page, '.home-actions .quick-play');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath('title.png') });
  expect([...requests]).toEqual([]);
  await press('Quick play');
  const first = await dealt(page);
  expect(first.gear.length).toBe(4);
  expect(first.unlocked).toEqual(unlocked);
  expect(first.cast).toEqual(casting(first.seed, 0, first.contentVersion));
  await expect(page.locator('.draw-ticket')).toContainText(
    worldById(first.world).name,
  );
  await page
    .locator('.draw-stickers img')
    .evaluateAll((els) =>
      Promise.all(els.map((el) => (el as HTMLImageElement).decode())),
    );
  await page.waitForFunction(() => window.__hoof.state.phaseTime > 0.5);
  await page.screenshot({ path: info.outputPath('deal.png') });
  await press('Pause game');
  const ledger = page.getByRole('region', { name: 'Borrowed gear' });
  for (const id of first.gear)
    await expect(ledger).toContainText(relicById(id).name);
  const pictures = new Set(first.gear.map(relicArt));
  // Cold Storage throws frozen fish even when the cod isn't the equipped power.
  if (first.gear.includes('fridge')) pictures.add(relicArt('cod'));
  expect(requests).toEqual(pictures);
  await clearTarget(page, '.gear-card .arcade-button');
  await page.screenshot({ path: info.outputPath('pause.png') });
  await press('RESUME');
  // A missed jump is a real recorded Quick result too.
  await page.waitForFunction(() => window.__hoof.screen === 'results');
  await clearTarget(page, '.quick-options .start-button');
  await clearTarget(page, '.quick-options .shuffle');
  await page.screenshot({ path: info.outputPath('again.png') });
  await press('AGAIN');
  const next = await dealt(page);
  expect(next.world).toBe(first.world);
  expect(next.gear).toEqual(first.gear);
  expect(next.cast?.opening).not.toBe(first.cast?.opening);
  await page.waitForFunction(() => window.__hoof.screen === 'results');
  await press('Quick play');
  const final = await dealt(page);
  expect(final.world).not.toBe(first.world);
  expect(final.gear.every((id) => !first.gear.includes(id))).toBe(true);
  expect(final.cast?.apex).not.toBe(next.cast?.apex);
  expect(final.cast?.finale).not.toBe(first.cast?.finale);
  expect(errors).toEqual([]);
});

test('the same cast and borrowed perks survive friend links, while Levels deals its own set', async ({
  page,
}) => {
  const run = Object.assign(newRun('quick', 93), new QuickDeck().draw(93));
  run.score = 5312;
  const link = new URL(challengeUrl(run, 'https://example.org/'));
  await page.goto(link.pathname + link.search);
  await page.locator('.route-gear summary').click();
  const gear = [...run.passives, run.ability];
  for (const id of gear)
    await expect(page.locator('.draw-ledger')).toContainText(
      relicById(id).name,
    );
  await page
    .getByRole('button', {
      name: 'Play ' + worldById(run.world).name,
      exact: true,
    })
    .click();
  const invited = await dealt(page);
  expect(invited.gear).toEqual(gear);
  expect(invited.cast).toEqual(casting(run.seed, 0, run.contentVersion));
  await page.getByRole('button', { name: 'Pause game' }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Levels' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.level-browser button')).toHaveCount(
    WORLDS.length,
  );
  await dialog.getByRole('button', { name: 'Surprise me' }).click();
  const fresh = await dealt(page);
  expect(fresh.world).not.toBe(invited.world);
  expect(fresh.gear.every((id) => !invited.gear.includes(id))).toBe(true);
  expect(fresh).toMatchObject({ mode: 'quick', target: null });
});

function freeControls(page: Page, touch: boolean) {
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  async function use(name: string) {
    if (touch) await button(name).tap();
    else await button(name).click();
  }
  return { button, use };
}

test('Free play picks a scene before extras and keeps the draft while changing scenes', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  const { button, use } = freeControls(
    page,
    info.project.name.startsWith('phone'),
  );
  await expect(button('Random world and gear')).toHaveCount(0);
  await use('Free play');
  const grid = page.locator('.pick-scene button');
  await expect(grid).toHaveCount(WORLDS.length);
  await expect(button('Play')).toHaveCount(0);
  await use('Choose Royal Flush Reef');
  await use('Pocket Black Hole');
  await use('Bean propulsion');
  await use('Questionable wings');
  await use(relicById('magnet').name);
  await expect(button(relicById('rubber').name)).toBeDisabled();
  await expect(page.locator('.ticket-bonus')).toContainText(
    'Scrap Metal Supernova',
  );
  await use('Remove Bean propulsion');
  await use(relicById('feather').name);
  await expect(page.locator('.ticket-bonus')).toContainText(
    'Legally a Chicken',
  );
  await use('Change scene');
  await use('Choose Borrowed Farm');
  await expect(button('Pocket Black Hole')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await use('Play');
  const run = await dealt(page);
  expect(run.world).toBe('farm');
  expect(run.gear).toEqual(['wings', 'magnet', 'feather', 'blackhole']);
  expect(errors).toEqual([]);
});

test('Free play advertises offscreen extras and keeps jumps and scrollbar usable through the last perk', async ({
  page,
}, info) => {
  const project = info.project.name;
  const touch = project.startsWith('phone');
  const { button, use } = freeControls(page, touch);
  await page.setViewportSize(
    project === 'phone'
      ? { width: 320, height: 568 }
      : touch
        ? { width: 568, height: 320 }
        : { width: 1280, height: 720 },
  );
  const errors = await openArena(page);
  await use('Free play');
  await use('Choose Royal Flush Reef');
  const powers = RELICS.filter((r) => r.ability).length + ' Powers';
  const perks = FREE_PERKS.length + ' Perks';
  const view = page
    .getByRole('region', { name: 'Powers and perks' })
    .locator('.extras-list');
  const first = view.getByRole('button').first();
  const last = view.getByRole('button').last();
  // Transformed thumbs and fractional WebKit pixels round just below 1.
  const fullyVisible = { ratio: 0.999 };
  const thumb = page.locator('.shelf-thumb');
  await expect(thumb).toBeInViewport(fullyVisible);
  await page.evaluate(() => document.fonts.ready);
  for (const name of [powers, perks, 'More'])
    await expect(button(name)).toBeInViewport(fullyVisible);
  await expect(first).toBeInViewport(fullyVisible);
  await expect(last).not.toBeInViewport();
  expect(
    await view.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('extras.png') });

  await use(perks);
  const heading = view.getByRole('heading', { name: /Add up to three perks/ });
  await expect(heading).toBeFocused();
  await expect(button('Bean propulsion')).toBeInViewport(fullyVisible);
  await page.screenshot({ path: info.outputPath('perks.png') });
  if (!touch) {
    await page.keyboard.press('Tab');
    await expect(button('Bean propulsion')).toBeFocused();
  }
  const offset = () => view.evaluate((el) => el.scrollTop);
  const start = await offset();
  await use('More');
  expect(await offset()).toBeGreaterThan(start);
  await use(powers);
  await expect(first).toBeInViewport(fullyVisible);
  const rail = await page.locator('.shelf-track').boundingBox();
  const grip = await thumb.boundingBox();
  if (!rail || !grip) throw Error('Missing extras scrollbar');
  const x = rail.x + rail.width / 2;
  const bottom = rail.y + rail.height - 2;
  if (touch) await page.touchscreen.tap(x, bottom);
  else {
    await page.mouse.move(x, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, bottom, { steps: 5 });
    await page.mouse.up();
  }
  await expect(last).toBeInViewport(fullyVisible);
  await expect(thumb).toBeInViewport(fullyVisible);
  await expect(button('Top')).toBeInViewport(fullyVisible);
  await expect(button('Play')).toBeInViewport(fullyVisible);
  await page.screenshot({ path: info.outputPath('last-perk.png') });
  await use('Top');
  await expect(first).toBeInViewport(fullyVisible);
  await expect(button('More')).toBeInViewport(fullyVisible);
  expect(errors).toEqual([]);
});
