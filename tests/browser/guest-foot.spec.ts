import { expect, test } from './fixtures';

test('only the selected wildcard streams, after the home premiere and outside the play gate', async ({
  page,
}) => {
  const pending = Promise.withResolvers<void>();
  const requests: string[] = [];
  const failures: string[] = [];
  page.on('pageerror', (e) => failures.push(e.message));
  await page.route(
    /\/arcade\/stomp-(?:director|pigeon|executive|zombie|flakes)\.webp(\?.*)?$/,
    async (route) => {
      requests.push(new URL(route.request().url()).pathname);
      await pending.promise;
      await route.continue();
    },
  );
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const launch = (premiere: boolean) =>
    page.evaluate(async (home) => {
      const c = window.__hoof;
      c.home();
      c.startRun('quick');
      const run = c.run;
      if (!run) throw Error('Missing Quick outing');
      // This exact Farm draw asks for the director on a return visit.
      run.seed = 22;
      run.ability = 'spring';
      run.passives = [];
      c.save.soles = { home: home ? [] : ['farm'] };
      await c.launch('farm');
      c.pause(true);
      return {
        screen: c.screen,
        error: c.error,
        guest: c.state.wildFoot ?? null,
      };
    }, premiere);
  const ready = { screen: 'game', error: '', guest: null };
  try {
    expect(await launch(true)).toEqual(ready);
    expect(requests).toEqual([]);
    expect(await launch(false)).toEqual(ready);
    await expect.poll(() => requests).toEqual(['/arcade/stomp-director.webp']);
  } finally {
    pending.resolve();
  }
  await page.waitForFunction(() => window.__hoof.state.wildFoot === 'director');
  const print = await page.evaluate(() => {
    const { renderer } = window.__hoof;
    const boot = renderer.textures['stomp-director'];
    return {
      material:
        boot?.source === renderer.textures['sole-director-clap']?.source,
      sheet: boot?.width,
      siblings: ['pigeon', 'zombie', 'flakes', 'executive'].filter(
        (id) => renderer.textures['stomp-' + id],
      ),
    };
  });
  expect(print).toEqual({ material: true, sheet: 448, siblings: [] });
  expect(failures).toEqual([]);
});
