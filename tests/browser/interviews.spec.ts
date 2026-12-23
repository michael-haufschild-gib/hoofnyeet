import { expect, openArena, test, type Page } from './fixtures';

async function answer(page: Page) {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const path = '/lib/game/run.ts';
    const { newRun }: typeof import('../../lib/game/run') = await import(path);
    c.run = { ...newRun('tour', 1), attempt: 1, status: 'pitstop' };
    Object.assign(c.state, {
      phase: 'results',
      world: 'opera',
      landing: 'cartwheel',
      launched: true,
      distance: 2199.7,
      flightDistance: 344,
      outfit: { ponyId: 'midnight', hat: 'helmet' },
    });
    c.screen = 'results';
    c.publish();
    await document.fonts.ready;
  });
  return errors;
}

function bounds() {
  const read = (query: string) => {
    const box = document.querySelector(query)?.getBoundingClientRect();
    if (!box) throw Error('Missing ' + query);
    return box;
  };
  const interview = read('.curtain-call');
  const face = read('.curtain-art');
  const reply = document.querySelector('#interview-answer');
  if (!reply) throw Error('Missing interview');
  const line = reply.getBoundingClientRect();
  const space = read('.result-screen');
  const brand = read('.brand');
  const sound = read('.header-actions');
  const hit = document.elementFromPoint(
    line.left + line.width / 2,
    line.top + line.height / 2,
  );
  const clear = line.bottom <= space.top || line.right <= space.left;
  const controls = document.querySelectorAll('.topbar button');
  const targets = [...controls].every((button) => {
    const b = button.getBoundingClientRect();
    const center = document.elementFromPoint(
      b.x + b.width / 2,
      b.y + b.height / 2,
    );
    const min = window.innerWidth === 320 ? 44 : 34;
    return b.width >= min && b.height >= min && button.contains(center);
  });
  return {
    text:
      Number.parseFloat(getComputedStyle(reply).fontSize) >= 12 &&
      line.width > 50 &&
      line.height > 9 &&
      line.top >= 0 &&
      line.bottom <= window.innerHeight,
    portrait: face.width >= 32 && face.height >= 32,
    controls: controls.length === 3 && targets,
    hit: !!hit?.closest('.curtain-call'),
    edges: line.left >= 0 && line.right <= window.innerWidth,
    size: interview.height >= 42 && interview.width >= 44,
    clear,
    chrome:
      interview.top >= brand.bottom ||
      (interview.left > brand.right && interview.right < sound.left),
  };
}

test('on short phones the interview still fits between controls, including the full venue story and costume coda', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await answer(page);
  const mic = page.getByRole('button', { name: 'Interview Midnight Snack' });
  for (const [width, height] of [
    [320, 450],
    [320, 568],
    [360, 640],
    [375, 667],
    [568, 320],
    [390, 844],
    [1024, 680],
    [1440, 412],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(mic).toBeVisible();
    await expect(mic).toHaveAccessibleDescription(/.+/);
    const opening = await page.locator('#interview-answer').innerText();
    const lines = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const fit = await page.evaluate(bounds);
      expect(fit, width + ' by ' + height + ' line ' + i).toEqual({
        text: true,
        portrait: true,
        controls: true,
        hit: true,
        edges: true,
        size: true,
        clear: true,
        chrome: true,
      });
      lines.add(await page.locator('#interview-answer').innerText());
      await mic.click();
    }
    expect(lines.size).toBe(6);
    expect(lines.has('They’ve got me in the programme as a rest.')).toBe(true);
    await expect(mic).toHaveAccessibleDescription(opening);
  }
  expect(
    await mic.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  expect(errors).toEqual([]);
});

test('the horse reacts on the mic, keeping the score and visible tap target fixed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const costumes: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/arcade/curtain-'))
      costumes.push(request.url());
  });
  const errors = await answer(page);
  const mic = page.getByRole('button', { name: 'Interview Midnight Snack' });
  const answerBox = page.locator('.result-screen');
  await expect(mic).toBeVisible();
  await mic.locator('.interview-portrait img').evaluate((img) => {
    if (!(img instanceof HTMLImageElement)) throw Error('Missing portrait');
    return img.decode();
  });
  await answerBox.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const before = await answerBox.boundingBox();
  await mic.press('Enter');
  await expect(mic).toHaveAccessibleDescription('She hit the high C.');
  const figure = mic.locator('.interview-sprite');
  await expect(figure).toHaveAttribute('data-skin', /^midnight-/);
  const pose = await figure.evaluate((el) => {
    const sheet = el.querySelector('img')?.currentSrc;
    if (!sheet) throw Error('No costume loaded');
    const ink = Array.from(el.querySelectorAll('i')).filter((part) =>
      getComputedStyle(part).backgroundImage.includes(sheet),
    );
    const moving = el
      .getAnimations({ subtree: true })
      .filter(
        (run) => run.playState === 'running' && run instanceof CSSAnimation,
      )
      .map((run) => run.effect?.getTiming().iterations ?? 1);
    return {
      attachments: ink.length,
      loops: moving.sort((a, b) => a - b),
      sheet,
    };
  });
  expect(pose.attachments).toBe(3);
  expect(pose.loops).toEqual([1, 2, 2]);
  expect(costumes).toEqual([pose.sheet]);
  expect(await answerBox.boundingBox()).toEqual(before);
  expect(errors).toEqual([]);
});
