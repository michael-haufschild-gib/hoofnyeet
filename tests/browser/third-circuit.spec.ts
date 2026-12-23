import { test, expect, openArena, smallPhone } from './fixtures';
import { WORLDS } from '../../lib/game/content';

test.use({ preload: false });

test('the Tour offers every pair at once without loading their arenas', async ({
  page,
}, info) => {
  await smallPhone(page, info.project.name);
  const loaded = new Set<string>();
  const errors = await openArena(page);
  page.on('request', (r) => loaded.add(new URL(r.url()).pathname));
  await page.getByRole('button', { name: /^(PLAY TOUR|New tour)/ }).click();
  await page.getByRole('button', { name: /Grand Tour 18 events/ }).click();
  const group = page.getByRole('group', { name: 'Level pair' });
  const select = (name: string) =>
    group.getByRole('button', { name, exact: true });
  await expect(group.getByRole('button')).toHaveCount(4, { timeout: 3000 });
  for (const [name, selected, next] of [
    ['Borrowed Farm', 'Farm + Candy', 'Glue + Chapel'],
    ['Glue Lagoon', 'Glue + Chapel', 'Toe Tag + Flume'],
    ['Toe Tag Alps', 'Toe Tag + Flume', 'Reef + Supper'],
    ['Royal Flush Reef', 'Reef + Supper', 'Farm + Candy'],
  ] as const) {
    await expect(
      page.getByRole('button', { name: 'Play ' + name }),
    ).toBeVisible();
    await expect(
      group.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(selected);
    await expect(select(next)).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const fit = await page
      .locator('.level-pairs button,.route-card')
      .evaluateAll(async (list) => {
        return Promise.all(
          list.map(async (el) => {
            const b = el.getBoundingClientRect();
            const img = el.querySelector('img');
            if (img) await img.decode();
            return [
              b.x >= 0,
              b.right <= innerWidth,
              b.top >= 0,
              b.bottom <= innerHeight,
              img !== null || el.scrollWidth <= el.clientWidth + 1,
              el.contains(
                document.elementFromPoint(
                  b.x + b.width / 2,
                  b.y + b.height / 2,
                ),
              ),
              img ? img.naturalWidth === 420 : b.height >= 36,
            ];
          }),
        );
      });
    expect(fit.flat().every(Boolean), JSON.stringify(fit)).toBe(true);
    await select(next).click();
  }
  await expect(
    page.getByRole('button', { name: 'Play Borrowed Farm' }),
  ).toBeVisible();
  expect(WORLDS.filter((w) => loaded.has(w.art)).map((w) => w.id)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the same UTC day can reopen both archived and new invitations on their own course', async ({
  page,
}, info) => {
  await smallPhone(page, info.project.name);
  for (const [v, seed, pairs, id] of [
    [10, 3672535949, 56, 'chapel'],
    [11, 2282636964, 63, 'flume'],
  ] as const) {
    const world = WORLDS.find((entry) => entry.id === id);
    if (!world) throw Error('Missing stop ' + id);
    const day = 'mode=daily&date=2026-12-24&target=1981';
    await page.goto(`/?${day}&v=${v}&seed=${seed}&pairs=${pairs}`);
    await page.waitForFunction(() => window.__hoof?.ready);
    await expect(page.locator('.level-pairs')).toHaveCount(0);
    await page.getByRole('button', { name: 'Play ' + world.name }).click();
    await page.waitForFunction(() => {
      const game = window.__hoof;
      return game.screen === 'game' && game.ready;
    });
    const live = await page.evaluate(() => {
      const { world, contentVersion } = window.__hoof.state;
      return { world, contentVersion };
    });
    expect(live).toEqual({ world: id, contentVersion: v });
    await page.reload();
    await page.waitForFunction(() => window.__hoof?.ready);
    const restored = await page.evaluate(() => {
      const run = window.__hoof.run;
      return [
        run?.world,
        run?.contentVersion,
        run?.target,
        run?.pairs,
        run?.route,
      ];
    });
    expect(restored).toEqual([id, v, 1981, pairs, [id]]);
  }
});
