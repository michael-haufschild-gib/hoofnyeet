import { test, expect, expectWholeStage } from './fixtures';
import { resumePlay, returnHome } from './inputs';
import { isKitWorld } from '../../lib/game/catalogue/kits';
import { courseTrack } from '../../lib/game/catalogue/audio-assets';

// Dev Vite imports small JS modules for both candidate asset URLs.
// Count only the binary, while still rejecting imports before interaction.
function binaries(urls: string[]) {
  return urls.filter((url) => {
    const { pathname, searchParams } = new URL(url);
    return pathname.endsWith('.wasm') && !searchParams.has('url');
  });
}

test.use({ preload: false, firstRun: true });

test('opening menus stays off the GPU and physics download, even when a challenge comes first', async ({
  page,
}) => {
  const engine: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (
      /(\.wasm\b|\/art\/sprites\.json|\/lib\/game\/(art-metrics\.json|art\/spine\/buttercup\.json|(renderer|crash)\.ts)|\/pixi_js(\.js)?\?)/.test(
        r.url(),
      )
    )
      engine.push(r.url());
  });
  await page.goto('/');
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await expect(quick).toBeEnabled();
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Hoof and Yeet home' }).click();
  await expect(quick).toBeEnabled();
  expect(engine).toEqual([]);
  await quick.click();
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  expect(binaries(engine)).toHaveLength(1);
  expect(engine.filter((u) => u.includes('sprites.json'))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('outfit portraits and a cold course share one renderer, while the wardrobe needs no physics', async ({
  page,
}) => {
  const engine: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (/(\.wasm\b|\/art\/sprites\.json)/.test(u)) engine.push(u);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Pony & hats', exact: true }).click();
  await expect(
    page.locator('img[src^="data:image/png"]').first(),
  ).toBeVisible();
  expect(engine).toHaveLength(1);
  expect(engine[0]).toContain('sprites.json');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  expect(engine.filter((url) => url.includes('sprites.json'))).toHaveLength(1);
  expect(binaries(engine)).toHaveLength(1);
});

test('a failed cold sprite manifest can be retried without duplicate scene children', async ({
  page,
}) => {
  let requests = 0;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/art/sprites.json', async (r) => {
    if (++requests === 1) await r.fulfill({ status: 503, body: 'Unavailable' });
    else await r.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(0);
  await page.getByRole('button', { name: 'TRY AGAIN', exact: true }).click();
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  const result = await page.evaluate(() => {
    const c = window.__hoof;
    return {
      ready: c.renderer.ready,
      attempt: c.run?.attempt,
    };
  });
  expect(result).toEqual({ ready: true, attempt: 1 });
  await expectWholeStage(page);
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});

test('leaving while the initial drawing loads restores a playable title and makes a later launch safe', async ({
  page,
}) => {
  const gate = Promise.withResolvers<void>();
  const res = Promise.withResolvers<void>();
  let requests = 0;
  await page.route('**/art/sprites.json', async (route) => {
    requests++;
    res.resolve();
    await gate.promise;
    await route.continue();
  });
  await page.goto('/');
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await quick.click();
  await res.promise;
  const canvas = page.locator('.arena canvas');
  await expect(canvas).toHaveCSS('visibility', 'hidden');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(quick).toBeEnabled();
  await expect(page.locator('.arena[data-preparing]')).toHaveCount(0);
  await quick.click();
  gate.resolve();
  await page.waitForFunction(
    () => window.__hoof.screen === 'game' && window.__hoof.ready,
  );
  await expect(canvas).toHaveCSS('visibility', 'visible');
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(1);
  expect(requests).toBe(1);
});

test('a cold Quick play does not depend on menu music or a different course track', async ({
  page,
}) => {
  const tracks: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (
      /^\/audio\/(main|farm|candy|carnival|office|moon|afterlife|boss-act\d)\.mp3$/.test(
        path,
      )
    )
      tracks.push(path);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  const world = await page.evaluate(() => window.__hoof.state.world);
  // Six orchestras also play the intro. Their standby song is only
  // downloaded on devices where the native score cannot be allocated.
  const expected = isKitWorld(world)
    ? []
    : ['/audio/' + courseTrack(world, false) + '.mp3'];
  expect(tracks).toEqual(expected);
  await page.getByRole('button', { name: 'LET’S GO' }).click();
  const title = page.waitForResponse('**/audio/main.mp3');
  await returnHome(page);
  await page.getByRole('button', { name: 'Boop Buttercup' }).click();
  expect((await title).ok()).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Quick play', exact: true }),
  ).toBeEnabled();
  expect(tracks).toEqual([...expected, '/audio/main.mp3']);
});

test('a 2x or 3x phone requests a single sharp copy of each title drawing', async ({
  browser,
  baseURL,
}) => {
  for (const [density, widths] of [
    [2, [816, 864]],
    [3, [1088, 1200]],
  ] as const) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: density,
      ignoreHTTPSErrors: true,
    });
    try {
      const downloads: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (/^\/arcade\/(wordmark|buttercup)-/.test(path)) downloads.push(path);
      });
      await page.goto('/');
      await expect(
        page.getByRole('button', { name: 'Boop Buttercup' }),
      ).toBeVisible();
      const art = await page
        .locator('.cover-art img')
        .evaluateAll(async (images) => {
          const sizes = [];
          for (const image of images) {
            if (!(image instanceof HTMLImageElement))
              throw new Error('Expected cover artwork');
            await image.decode();
            // currentSrc is density corrected. Measure the selected file directly.
            const source = new Image();
            source.src = image.currentSrc;
            await source.decode();
            const width = Math.min(
              image.clientWidth,
              (image.clientHeight * source.naturalWidth) / source.naturalHeight,
            );
            sizes.push({
              pixels: source.naturalWidth,
              display: width * devicePixelRatio,
            });
          }
          return sizes;
        });
      expect(art.map((image) => image.pixels)).toEqual(widths);
      for (const { pixels, display } of art)
        expect(pixels).toBeGreaterThanOrEqual(display);
      expect(downloads).toHaveLength(2);
    } finally {
      await page.close();
    }
  }
});

test('late crossover voices cannot delay a plain game and a loadout fetches only its missing samples', async ({
  page,
}) => {
  const sounds: string[] = [];
  const powers = new Set([
    'nuclear',
    'blackhole',
    'eject',
    'organ-applause',
    'retina-zap',
    'haunted-encore',
    'gas-spring',
  ]);
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    const id = /^\/audio\/([^/]+)\.mp3$/.exec(pathname)?.[1];
    if (id && powers.has(id)) sounds.push(id);
  });
  // This fixed deal has no nuclear guest, equipment pair or active singer.
  // A random Quick play could legitimately require any one of them.
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/audio/blackhole.mp3', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const loading = page.evaluate(async () => {
    const c = window.__hoof;
    c.startRun('quick');
    if (!c.run) throw Error('Missing Quick outing');
    c.run.seed = 0;
    c.run.ability = 'spring';
    c.run.passives = [];
    await c.launch('farm');
    return c.screen;
  });
  const start = page.getByRole('button', { name: 'LET’S GO' });
  const crossover = [
    'blackhole',
    'eject',
    'gas-spring',
    'organ-applause',
    'retina-zap',
  ];
  try {
    await expect(start).toBeEnabled();
    expect(await loading).toBe('game');
    await expect.poll(() => [...sounds].sort()).toEqual(crossover);
  } finally {
    release();
  }
  await start.click();
  await returnHome(page);
  const kit = await page.evaluate(async () => {
    const c = window.__hoof;
    c.startRun('quick');
    if (!c.run) throw new Error('Missing Quick outing');
    c.run.seed = 0;
    c.run.ability = 'dynamite';
    c.run.passives = ['eyes', 'magnet', 'rubber'];
    await c.launch('farm');
    return { screen: c.screen, error: c.error, equipment: c.state.equipment };
  });
  expect(kit).toEqual({
    screen: 'game',
    error: '',
    equipment: ['eyes', 'magnet', 'rubber', 'dynamite'],
  });
  expect(sounds.sort()).toEqual([...crossover, 'nuclear'].sort());
});

test('first play can run with the small cast while three full prints wait on a slow network', async ({
  page,
}) => {
  const { promise: paused, resolve: release } = Promise.withResolvers<void>();
  let interrupted;
  const urls: string[] = [];
  await page.route(
    /\/arcade\/(?:airsick|giblets|riot)\.webp(\?.*)?$/,
    async (route) => {
      urls.push(route.request().url());
      await paused;
      await route.continue();
    },
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  try {
    await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeEnabled();
    await page.waitForFunction(() => window.__hoof.screen === 'game');
    expect(urls).toEqual([]);
    await page.getByRole('button', { name: 'LET’S GO' }).click();
    await expect.poll(() => urls.length).toBe(3);
    const crisp = await page.evaluate(() => {
      const { captain, chipper, glutton } = window.__hoof.renderer.textures;
      return [
        captain?.frame.width,
        chipper?.source === glutton?.source,
        captain?.width,
      ];
    });
    expect(crisp).toEqual([48, true, 192]);
    interrupted = await page.evaluateHandle(() => {
      const batch = window.__hoof.renderer.prepareCompany();
      window.dispatchEvent(
        new PageTransitionEvent('pagehide', { persisted: true }),
      );
      return { batch };
    });
  } finally {
    release();
  }
  const hidden = await interrupted.evaluate(async ({ batch }) => {
    await batch;
    const { state, renderer } = window.__hoof;
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    );
    return [state.paused, renderer.textures.captain?.frame.width];
  });
  await interrupted.dispose();
  expect(hidden).toEqual([true, 48]);
  await resumePlay(page, 0);
  const loaded = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const fallback = await r.prepareCompany();
    const { captain, chipper, glutton } = r.textures;
    return [
      captain?.frame.width,
      chipper?.source === glutton?.source,
      captain?.width,
      fallback.length,
    ];
  });
  expect(loaded).toEqual([192, false, 192, 0]);
  expect(new Set(urls).size).toBe(3);
});
