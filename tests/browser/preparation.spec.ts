import { test, expect } from './fixtures';

test('leaving preparation cannot launch a stale round and focus loss pauses a prepared round', async ({
  page,
}) => {
  const sound = '**/audio/tissue-stretch.mp3';
  const pending = Promise.withResolvers<void>();
  await page.route(sound, async (route) => {
    await pending.promise;
    await route.continue();
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const waiting = page.waitForRequest(sound);
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await expect(
    page.getByText('Preparing course', { exact: true }),
  ).toBeVisible();
  const request = await waiting;
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  pending.resolve();
  // Either the browser cancels the fetch or the decoded file arrives late.
  // Wait for that specific request rather than guessing how long it takes.
  const response = await request.response();
  await response?.finished();
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('home');
  expect(await page.evaluate(() => window.__hoof.run?.attempt)).toBe(0);
  // Hold the public GPU preparation boundary to exercise an interruption after
  // network completion, without changing simulation or mocking browser audio.
  await page.evaluate(() => {
    const c = window.__hoof,
      prepare = c.renderer.prepareLevel.bind(c.renderer);
    c.renderer.prepareLevel = async (...args) => {
      await prepare(...args);
      window.dispatchEvent(new Event('blur'));
    };
  });
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
  await expect(
    page.getByRole('button', { name: 'RESUME', exact: true }),
  ).toBeVisible();
});

test('all six prepared worlds play their booked sounds without late asset requests', async ({
  page,
}) => {
  test.setTimeout(90000);
  const late: string[] = [],
    errors: string[] = [];
  let playing = false;
  page.on('request', (request) => {
    if (playing && /\/(art|audio)\//.test(request.url()))
      late.push(request.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  for (const world of [
    'farm',
    'candy',
    'carnival',
    'office',
    'moon',
    'afterlife',
  ] as const) {
    await page.evaluate(async (world) => {
      const c = window.__hoof;
      c.home();
      c.startRun('tour');
      c.run!.stage = ['farm', 'candy'].includes(world)
        ? 2
        : ['carnival', 'office'].includes(world)
          ? 5
          : 8;
      await c.launch(world);
      c.pause(true);
    }, world);
    expect(await page.evaluate(() => window.__hoof.error)).toBe('');
    playing = true;
    const proof = await page.evaluate(async (world) => {
      const path = '/lib/game/catalogue/audio-assets.ts';
      const { EFFECT_AUDIO, levelAudio } = await import(path);
      const songs = '/lib/game/audio/mix/backing.ts';
      const { MUSIC_AUDIO } = await import(songs);
      const c = window.__hoof;
      const buffers = (
        c.audio as unknown as { buffers: Map<string, AudioBuffer> }
      ).buffers;
      const booking = levelAudio(
        world,
        true,
        { mode: 'tour', equipment: c.state.equipment },
        c.state.bill,
      );
      const missing = booking.filter((id: string) => !buffers.has(id));
      const tracks = MUSIC_AUDIO.filter((id: string) => buffers.has(id));
      for (const sound of EFFECT_AUDIO.filter((id: string) =>
        booking.includes(id),
      ))
        c.audio.event({ kind: 'crunch', sound, x: 0, y: 0 });
      c.renderer.draw(c.state, 0, c.state.time);
      await new Promise((resolve) => setTimeout(resolve, 150));
      return {
        missing,
        tracks,
        queued: c.renderer.app.renderer.prepare.getQueue().length,
      };
    }, world);
    expect(proof.missing).toEqual([]);
    const act = ['farm', 'candy'].includes(world)
      ? 1
      : ['carnival', 'office'].includes(world)
        ? 2
        : 3;
    expect(proof.tracks).toEqual(['boss-act' + act]);
    expect(proof.queued).toBe(0);
    playing = false;
  }
  expect(late).toEqual([]);
  expect(errors).toEqual([]);
});
