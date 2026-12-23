import { expect, test, type Page } from './fixtures';

test.use({ preload: false, firstRun: true });

async function observeOutput(page: Page) {
  await page.addInitScript(() => {
    const media = HTMLMediaElement.prototype;
    media.load = new Proxy(Reflect.get(media, 'load'), {
      apply(load, player: HTMLMediaElement, args) {
        if (player instanceof HTMLAudioElement) {
          if (player.src) {
            const local = player.src.startsWith('data:audio/');
            if (document.currentScript) performance.mark('early');
            performance.mark(local && player.muted ? 'local' : 'unexpected');
            player.addEventListener('play', () => performance.mark('played'));
          } else performance.mark('released');
        }
        return Reflect.apply(load, player, args);
      },
    });
    window.AudioContext = new Proxy(window.AudioContext, {
      construct(Context, args) {
        performance.mark('device');
        return Reflect.construct(Context, args);
      },
    });
  });
}

function audioMarks(page: Page) {
  return page.evaluate(() => {
    const count = (name: string) => performance.getEntriesByName(name).length;
    return {
      early: count('early'),
      local: count('local'),
      released: count('released'),
      played: count('played'),
      devices: count('device'),
      unexpected: count('unexpected'),
    };
  });
}

test('the title asks to play at once and a cold Quick gesture wakes that same context', async ({
  page,
  browserName,
}) => {
  await observeOutput(page);
  await page.goto('/');
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await expect(quick).toBeEnabled();
  const primed = await page.evaluate(() => {
    window.addEventListener(
      'click',
      () => {
        if (window.__hoof.audio.context) performance.mark('in-click');
      },
      { once: true },
    );
    return Number('sinkId' in AudioContext.prototype);
  });
  // Playwright's WebKit takes opening a page for a gesture and plays at once.
  expect(await page.evaluate(() => window.__hoof.snapshot().audio)).toBe(
    browserName === 'webkit' ? 'running' : 'suspended',
  );
  await quick.click();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  expect(
    await page.evaluate(() => performance.getEntriesByName('in-click').length),
  ).toBe(1);
  await expect
    .poll(() => audioMarks(page))
    .toEqual({
      early: primed,
      local: primed,
      released: primed,
      played: 0,
      devices: 1,
      unexpected: 0,
    });
  await page.getByRole('button', { name: 'LET’S GO' }).click();
  await page.waitForFunction(
    () => window.__hoof.audio.context?.state === 'running',
  );
});

test('saved Mute leaves the browser media service untouched through course entry', async ({
  page,
}) => {
  await observeOutput(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'hoof-and-yeet:v2',
      JSON.stringify({ version: 2, music: false, effects: false }),
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.screen === 'game');
  expect(await audioMarks(page)).toEqual({
    early: 0,
    local: 0,
    released: 0,
    played: 0,
    devices: 0,
    unexpected: 0,
  });
  expect(await page.evaluate(() => window.__hoof.snapshot().audio)).toBe(
    'locked',
  );
});

for (const storage of ['denied', 'occupied']) {
  test(`${storage} storage defers the output check to the controller without losing the title`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await observeOutput(page);
    await page.addInitScript((state) => {
      if (state === 'occupied') localStorage.setItem('unrelated', 'yes');
      else
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Private storage', 'SecurityError');
          },
        });
    }, storage);
    await page.goto('/');
    await expect(
      page.getByRole('button', { name: 'Quick play', exact: true }),
    ).toBeEnabled();
    const primed = await page.evaluate(() =>
      Number('sinkId' in AudioContext.prototype),
    );
    await expect
      .poll(() => audioMarks(page))
      .toEqual({
        early: 0,
        local: primed,
        released: primed,
        played: 0,
        devices: 1,
        unexpected: 0,
      });
    expect(errors).toEqual([]);
  });
}
