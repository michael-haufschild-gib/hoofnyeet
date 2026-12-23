import sharp from 'sharp';
import { courseBehindCard, expect, test } from './fixtures';
import { waitForTakeoff } from './inputs';

test.use({ preload: false, firstRun: true });

async function whitePixels(image: Buffer) {
  const { data, info } = await sharp(image)
    .raw()
    .toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (Math.min(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) > 175)
      count++;
  }
  return count;
}

test('title labels keep bright letterforms when a browser paints its stroke last', async ({
  page,
}) => {
  await page.goto('/');
  const label = page.getByText('Daily', { exact: true }).first();
  await label.waitFor();
  await page.evaluate(() => document.fonts.ready);
  // Chromium 90 advertises SVG paint-order but ignores it for HTML text.
  const rule = '.home-destinations button span';
  await page.addStyleTag({
    content:
      rule +
      ' { background: black !important; paint-order: normal !important; }',
  });
  const defaultOrder = await whitePixels(await label.screenshot());
  await page.addStyleTag({
    content: rule + ' { -webkit-text-stroke: 0 !important; }',
  });
  const plainFill = await whitePixels(await label.screenshot());
  expect(plainFill).toBeGreaterThan(35);
  expect(defaultOrder).toBeGreaterThan(0.8 * plainFill);
});

test('both hand-lettered faces load locally with one compressed file per weight', async ({
  page,
}) => {
  const fonts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font')
      fonts.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  expect(fonts).toEqual(['/fonts/nunito-bold-ui.woff2']);
  const loaded = await page.evaluate(async () => {
    const labels = [
      '400 20px "Lilita One"',
      ...[400, 700, 900].map((w) => w + ' 20px Nunito'),
    ];
    const faces = await Promise.all(
      labels.map((name) => document.fonts.load(name)),
    );
    await Promise.all(
      labels.map((name) =>
        document.fonts.load(name, 'Piñata · OH CRÊPE! “Purée” − × → ✓ ★'),
      ),
    );
    return faces.map((face) => face[0]?.status);
  });
  expect(loaded).toEqual(['loaded', 'loaded', 'loaded', 'loaded']);
  expect(fonts.sort()).toEqual([
    '/fonts/nunito-bold-ui.woff2',
    '/fonts/nunito-regular-ui.woff2',
    '/fonts/nunito-semibold-ui.woff2',
  ]);
});

test('Nunito keeps the original label pixels and complete multilingual faces', async ({
  page,
}) => {
  await page.goto('/');
  const label = page.locator('.quick-play small');
  await label.waitFor();
  const matches = await label.evaluate(async (node) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1300;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas missing');
    const print = (font: string, text: string) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = font;
      ctx.fillText(text, 8, 41);
      return canvas.toDataURL();
    };
    const sample = 'Quick play · Who’s in the boot? Piñata a\u0301 × 23…';
    const other = 'Łódź, Їжа, Я! Hòa Bình';
    document.documentElement.lang = 'pl';
    const family = getComputedStyle(node).fontFamily;
    const results = [];
    for (const weight of [400, 700, 900]) {
      const ui = weight + ' 32px Nunito';
      const complete = weight + ' 32px ' + family;
      const extra = await document.fonts.load(ui, 'ŁЇЯộ');
      await document.fonts.load(ui, sample);
      await document.fonts.load(complete, other);
      results.push({
        fallback: extra.some((face) => face.status === 'loaded'),
        same: print(ui, sample) === print(complete, sample),
      });
    }
    return { family, results };
  });
  expect(matches.family).toContain('Nunito Full');
  expect(matches.results).toEqual(
    Array(3).fill({ fallback: true, same: true }),
  );
});

function olderWebKit() {
  for (const key of [
    'WeakRef',
    'FinalizationRegistry',
    'structuredClone',
    'createImageBitmap',
    'OffscreenCanvas',
  ])
    Reflect.deleteProperty(window, key);
  for (const key of [
    'findLast',
    'findLastIndex',
    'at',
    'toReversed',
    'toSorted',
    'toSpliced',
    'with',
  ])
    Reflect.deleteProperty(Array.prototype, key);
  Reflect.deleteProperty(Object, 'hasOwn');
  Reflect.deleteProperty(WebAssembly, 'instantiateStreaming');
  const supported = WebAssembly.validate;
  WebAssembly.validate = (bytes) => {
    if (bytes.byteLength < 90) return false;
    return supported(bytes);
  };
}

test('older engines launch a returning player with an unlocked coat', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(olderWebKit);
  await page.addInitScript(() => {
    localStorage.setItem(
      'hoof-and-yeet:v2',
      JSON.stringify({
        version: 2,
        rounds: 3,
        pony: 'bubblegum',
      }),
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.getByRole('button', { name: 'LET’S GO' }).click();
  await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const c = window.__hoof;
        return c.ready && c.state.phase === 'runup' && c.renderer.ponyId;
      }),
    )
    .toBe('bubblegum');
  expect(errors).toEqual([]);
});

test('older engines can open menus, launch, climb aboard, hit the ground and replay using a single MVP binary', async ({
  page,
}, info) => {
  test.setTimeout(100_000);
  const errors: string[] = [],
    resources: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.headers()['content-type']?.includes('application/wasm'))
      resources.push(r.url());
  });
  await page.addInitScript(olderWebKit);
  await page.goto('/');
  const label = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const launcher = label('Quick play');
  await expect(launcher).toBeEnabled();
  expect(resources).toEqual([]);
  const settings = label('Settings and hats');
  await settings.press('Enter');
  const toggle = page.getByRole('switch', { name: 'Music' });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await launcher.click();
  const play = label('LET’S GO');
  await courseBehindCard(page);
  expect(resources).toHaveLength(1);
  expect(resources[0]).toContain('rapier-mvp');
  await play.click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  for (let tap = 0; tap < 8; tap++) await page.keyboard.press('d');
  await waitForTakeoff(page);
  await page.keyboard.press('a');
  await page.locator('.action-pad.secondary.hot').click();
  await page.waitForFunction(() => window.__hoof.state.crew?.team.length === 1);
  const crew = page.getByRole('group', { name: 'Crash crew' });
  await expect(crew).toHaveCount(0);
  await label('Pause game').click();
  await expect(crew).toContainText('Crew 1');
  await label('RESUME').click();
  await expect(crew).toHaveCount(0);
  await page.waitForFunction(() => window.__hoof.state.phase === 'landing');
  // New runs send a rider on a successful bounce, including on MVP engines.
  await page.locator('.action-pad.primary.hot[aria-label="BOUNCE"]').click();
  await page.locator('.action-pad.secondary.hot').click();
  await expect(label('Replay')).toBeVisible({ timeout: 48_000 });
  const result = await page.evaluate(() => {
    const c = window.__hoof;
    const recording = c.recording();
    const { frames } = recording;
    const frame = frames[frames.length - 1];
    const start = frames[0]?.time ?? 0;
    const contact = frames.find((f) => f.wreck);
    const strike = frames.find((f) => f.wreck?.show?.stomp?.strike);
    return {
      crew: frame?.crew?.team.length,
      called: frame?.wreck?.show?.calls,
      fuel: frame?.wreck?.show?.bank?.paid,
      havoc: frame?.havoc,
      landed: !!frame?.wreck?.show?.stomp?.strike,
      rounds: c.save.rounds,
      music: c.save.music,
      native: typeof WeakRef,
      time: recording.duration,
      flight: frames.some((f) => f.phase === 'flight' && !f.wreck),
      contact: (contact?.time ?? 0) - start,
      strike: (strike?.time ?? 0) - start,
      settled: frame?.wreck?.settled,
    };
  });
  expect(result).toMatchObject({
    crew: 1,
    called: 1,
    landed: true,
    flight: true,
    settled: true,
    rounds: 1,
    music: false,
    native: 'undefined',
  });
  // The length now depends on momentum. The saved film must still include
  // the approach to the floor, the whole tumble, the strike and its hold.
  expect(result.contact).toBeGreaterThan(0);
  expect(result.strike).toBeGreaterThan(result.contact);
  expect(result.time - result.strike).toBeGreaterThan(0.16);
  expect(result.fuel).toBeGreaterThanOrEqual(750);
  await label('Replay').click();
  await label('Pause replay').click();
  await page.getByRole('slider', { name: 'Replay timeline' }).press('End');
  const havoc = page.getByLabel('Havoc score');
  await expect(havoc).toBeVisible();
  await expect(havoc).toHaveText(result.havoc?.toLocaleString() + ' havoc');
  await page.screenshot({
    path: 'output/playwright/legacy-' + info.project.name + '.png',
  });
  await label('Done').click();
  expect(resources).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a transient WebAssembly outage can be retried on the same course and does not burn insurance', async ({
  page,
}) => {
  const engines: string[] = [];
  await page.route(/\.wasm$/, async (route) => {
    engines.push(route.request().url());
    if (engines.length === 1) {
      await route.fulfill({ status: 503, body: 'Service unavailable' });
    } else await route.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^PLAY TOUR/ }).click();
  await page.getByRole('button', { name: 'Play Borrowed Farm' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  const setup = await page.evaluate(() => window.__hoof.run);
  expect(setup?.attempt).toBe(0);
  await page.getByRole('button', { name: 'TRY AGAIN', exact: true }).click();
  await courseBehindCard(page);
  expect(await page.evaluate(() => window.__hoof.run)).toMatchObject({
    seed: setup?.seed,
    insurance: setup?.insurance,
    world: 'farm',
    attempt: 1,
  });
  expect(engines).toHaveLength(2);
  expect(engines[0]).toBe(engines[1]);
  expect(engines[1]).toContain('rapier_wasm2d_bg');
});
