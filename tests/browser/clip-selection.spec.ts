import { expect, test, type Page } from './fixtures';
import { holdClipJobs } from './clip-jobs';

test.beforeEach(async ({ page }) => holdClipJobs(page));

async function scrapbook(page: Page) {
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  await page.getByRole('button', { name: /Scrapbook/ }).click();
  await expect(page.getByRole('dialog', { name: 'Scrapbook' })).toBeVisible();
}

async function select(page: Page, name: string) {
  await scrapbook(page);
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(
    page.getByRole('dialog', { name: 'Share your yeet' }),
  ).toBeVisible();
}

async function dismiss(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
}

async function startVideo(page: Page) {
  await page.getByRole('button', { name: 'MAKE VIDEO', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'CANCEL', exact: true }),
  ).toBeVisible();
}

async function finishVideo(page: Page) {
  await page.evaluate(() => window.__clipTest.job(-1).finish());
  await expect(page.getByRole('button', { name: 'SHARE VIDEO' })).toBeVisible();
  const preview = page.getByLabel('Your incident highlight');
  await expect(preview).toHaveAttribute('src', /^blob:/);
  return preview.evaluate((video: HTMLVideoElement) => video.src);
}

async function afterPaint(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

test('closing releases the preview and a different saved landing gets its own video', async ({
  page,
}) => {
  await select(page, 'Duck landing');
  await startVideo(page);
  const original = await finishVideo(page);
  await dismiss(page);
  await expect
    .poll(() => page.evaluate(() => window.__clipTest.revoked))
    .toContain(original);
  await select(page, 'Goose landing');
  await expect(page.getByRole('button', { name: 'SHARE VIDEO' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0);
  await startVideo(page);
  const next = await finishVideo(page);
  expect(
    await page.evaluate(async (url) => (await fetch(url)).json(), next),
  ).toEqual({
    distance: 234,
    portrait: true,
    captions: true,
  });
});

test('only changed options retire a preview and the replacement uses all three new settings', async ({
  page,
}) => {
  await select(page, 'Duck landing');
  await page.locator('.export-options summary').click();
  await startVideo(page);
  let previous = await finishVideo(page);
  await page.getByRole('button', { name: /VERTICAL/ }).click();
  await expect(page.getByLabel('Your incident highlight')).toHaveAttribute(
    'src',
    previous,
  );
  for (const change of [
    () => page.getByRole('button', { name: /LANDSCAPE/ }).click(),
    () => page.getByLabel('Highlight length').selectOption('8'),
    () => page.getByRole('switch', { name: 'Incident captions' }).click(),
  ]) {
    await change();
    await expect(page.getByLabel('Your incident highlight')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.__clipTest.revoked))
      .toContain(previous);
    await startVideo(page);
    previous = await finishVideo(page);
  }
  expect(
    await page.evaluate(async (url) => (await fetch(url)).json(), previous),
  ).toEqual({
    distance: 123,
    portrait: false,
    captions: false,
    duration: 8,
  });
  await dismiss(page);
  await select(page, 'Goose landing');
  await expect(page.getByLabel('Highlight length')).toHaveValue('8');
  await expect(page.locator('.export-options summary')).toContainText('6s');
  await startVideo(page);
  await expect(page.locator('.clip-stage')).not.toContainText('twelve seconds');
});

test('the selected archive row contributes missing scores and retains its costume when stricter viewing settings apply', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.__hoof.setPreference('gentle', true);
    const lab = window.__clipTest;
    const load = lab.load.bind(lab);
    lab.load = async (id) => {
      const incident = await load(id);
      const result = incident?.recording.frames.at(-1);
      if (!incident || !result) throw new Error('Missing test incident');
      Reflect.deleteProperty(result, 'havoc');
      incident.recording.appearance = {
        hat: 'party',
        gentle: false,
        reduced: true,
      };
      return incident;
    };
    const encode = lab.encode.bind(lab);
    lab.encode = (film, options) => {
      if (!film.appearance) throw new Error('Missing film appearance');
      const { hat, gentle, reduced } = film.appearance;
      const havoc = film.frames.at(-1)?.havoc;
      document.body.dataset.cut = [hat, gentle, reduced, havoc].join('/');
      return encode(film, options);
    };
  });
  await select(page, 'Duck landing');
  await startVideo(page);
  await finishVideo(page);
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-cut', 'party/true/true/25');
  const challenge = page.getByRole('button', { name: /challenge a friend/i });
  await expect(challenge).toHaveCount(0);
});

test('late encoder success, progress and errors cannot replace a newer export or resume its frame loop', async ({
  page,
}) => {
  await select(page, 'Duck landing');
  await startVideo(page);
  await dismiss(page);
  expect(
    await page.evaluate(() => window.__clipTest.job(0).signal.aborted),
  ).toBe(true);
  await select(page, 'Goose landing');
  await startVideo(page);
  await page.evaluate(() => {
    const old = window.__clipTest.job(0);
    const current = window.__clipTest.job(1);
    current.progress(0.35);
    old.progress(1);
    old.finish();
  });
  await afterPaint(page);
  expect(await page.evaluate(() => window.__hoof.exporting)).toBe(true);
  await expect(page.getByLabel('Your incident highlight')).toHaveCount(0);
  await expect(
    page.getByRole('progressbar', { name: 'Video progress' }),
  ).toHaveAttribute('aria-valuenow', '35');
  await page.getByRole('button', { name: 'CANCEL', exact: true }).click();
  expect(
    await page.evaluate(() => window.__clipTest.job(1).signal.aborted),
  ).toBe(true);
  await startVideo(page);
  await page.evaluate(() => window.__clipTest.job(1).fail());
  await afterPaint(page);
  expect(await page.evaluate(() => window.__hoof.exporting)).toBe(true);
  await expect(page.getByText('Expired encoder failed')).toHaveCount(0);
  await finishVideo(page);
  expect(await page.evaluate(() => window.__hoof.exporting)).toBe(false);
});

test('only the visible incident can deliver a pending image download', async ({
  page,
}) => {
  await select(page, 'Duck landing');
  const save = page.getByRole('button', { name: 'Save image', exact: true });
  await save.click();
  await dismiss(page);
  await select(page, 'Goose landing');
  await save.click();
  await page.evaluate(() => {
    const [old, current] = window.__clipTest.cards;
    if (!old || !current) throw new Error('Expected both image exports');
    current();
    old();
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        Promise.all(window.__clipTest.downloads.map((image) => image.text())),
      ),
    )
    .toEqual(['234']);
});

test('a delayed share sheet cannot download twice or deliver the previous recording after switching', async ({
  page,
}) => {
  await page.evaluate(() => {
    let attempts = 0;
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: {
        value: () =>
          new Promise<void>((_, reject) => {
            document.body.dataset.attempts = String(++attempts);
            window.addEventListener(
              'sheet-denied',
              () => reject(new DOMException('Blocked', 'NotAllowedError')),
              { once: true },
            );
          }),
      },
    });
    HTMLAnchorElement.prototype.click = function () {
      document.body.dataset.delivered = this.download;
    };
  });
  await select(page, 'Duck landing');
  await startVideo(page);
  await finishVideo(page);
  await page.getByRole('button', { name: 'SHARE VIDEO' }).dblclick();
  await dismiss(page);
  await select(page, 'Goose landing');
  await page.evaluate(() => window.dispatchEvent(new Event('sheet-denied')));
  await afterPaint(page);
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-attempts', '1');
  await expect(body).not.toHaveAttribute('data-delivered');
});

test('a touch browser without an activation probe can deliver its cached image on the next tap', async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      maxTouchPoints: { value: 1 },
      userActivation: { value: undefined },
    });
  });
  await select(page, 'Goose landing');
  const save = page.getByRole('button', { name: 'Save image', exact: true });
  await save.click();
  await page.evaluate(() => window.__clipTest.cards[0]?.());
  await expect(page.getByText(/Tap Save image again/)).toBeVisible();
  await save.click();
  const result = await page.evaluate(async () => {
    const { cards, downloads } = window.__clipTest;
    return [cards.length, downloads.length, await downloads[0]?.text()];
  });
  expect(result).toEqual([1, 1, '234']);
});

test('a late scrapbook read cannot replace the current archive after reopening', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.__clipTest.holdReads = true;
  });
  await scrapbook(page);
  await page.waitForFunction(() => window.__clipTest.reads.length === 1);
  await dismiss(page);
  await scrapbook(page);
  await page.waitForFunction(() => window.__clipTest.reads.length === 2);
  await page.evaluate(() => window.__clipTest.finishRead(1, 'Current landing'));
  await expect(
    page.getByRole('button', { name: /Current landing/ }),
  ).toBeVisible();
  await page.evaluate(() =>
    window.__clipTest.finishRead(0, 'Obsolete landing'),
  );
  await afterPaint(page);
  await expect(
    page.getByRole('button', { name: /Obsolete landing/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Current landing/ }),
  ).toBeVisible();
});

test('a slow selection cannot reopen a dismissed clip or replace the next chosen recording', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.__clipTest.hold = 'Duck landing';
  });
  await scrapbook(page);
  await page.getByRole('button', { name: /Duck landing/ }).click();
  await page.waitForFunction(
    () => typeof window.__clipTest.resume === 'function',
  );
  await dismiss(page);
  await select(page, 'Goose landing');
  await page.evaluate(() => {
    const finish = window.__clipTest.resume;
    if (!finish) throw new Error('The first read did not start');
    finish();
  });
  await afterPaint(page);
  await expect(page.locator('.export-options summary')).toContainText('6s');
  await startVideo(page);
  const video = await finishVideo(page);
  expect(
    await page.evaluate(async (src) => (await fetch(src)).json(), video),
  ).toEqual({
    distance: 234,
    portrait: true,
    captions: true,
  });
});

test('an unavailable archive and an evicted selection offer distinct recoveries without hiding other records', async ({
  page,
}) => {
  await page.evaluate(() => {
    const lab = window.__clipTest;
    const fetch = lab.list.bind(lab);
    lab.list = () => {
      lab.list = fetch;
      return Promise.reject(
        new DOMException('Disk temporarily denied', 'InvalidStateError'),
      );
    };
    const read = lab.load.bind(lab);
    lab.load = (key) =>
      key === 'Duck landing' ? Promise.resolve(undefined) : read(key);
  });
  await scrapbook(page);
  const problem = page.getByRole('alert');
  await expect(problem).toContainText('Couldn’t read saved landings', {
    timeout: 1500,
  });
  const refresh = page.getByRole('button', { name: 'Refresh landings' });
  await refresh.click();
  await page.getByRole('button', { name: /Duck landing/ }).click();
  await expect(problem).toContainText('That landing is no longer saved');
  await page.getByRole('button', { name: /Goose landing/ }).click();
  await expect(
    page.getByRole('dialog', { name: 'Share your yeet' }),
  ).toBeVisible();
  await expect(page.locator('.export-options summary')).toContainText('6s');
});
