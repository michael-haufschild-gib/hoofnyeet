import { earnedTour } from '../support/earned-tour';
import { smallPhone, test, expect, openArena, type Page } from './fixtures';

function luminance(rgb: string) {
  const channels = (rgb.match(/\d+/g) ?? []).map((part) => {
    const x = Number(part) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = channels;
  if (r === undefined || g === undefined || b === undefined)
    throw new Error('Expected RGB color, got ' + rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function clippedRack(page: Page) {
  const errors = await openArena(page);
  await page.getByRole('button', { name: /^(PLAY TOUR|New tour)/ }).click();
  await page.evaluate(() => {
    const c = window.__hoof;
    if (!c.run) throw new Error('Missing tour');
    Object.assign(c.run, {
      stage: 4,
      status: 'pitstop',
      rules: 'one-flap',
      world: 'office',
      route: ['farm', 'farm', 'farm', 'office', 'office'],
      rewardTaken: false,
      offers: ['wings', 'acrobat', 'piano'],
      passives: ['confetti', 'feather', 'eyes', 'beans'],
      ability: 'spring',
      salvage: 120,
    });
    c.screen = 'pitstop';
    c.state.phase = 'title';
    c.publish();
  });
  await expect(page.locator('.relic-card')).toHaveCount(3);
  return errors;
}

test('one-flap rack and paid swaps promise only the benefits of the chosen four slots', async ({
  page,
}, info) => {
  await smallPhone(page, info.project.name);
  const errors = await clippedRack(page);
  const boss = page.getByRole('complementary', { name: 'Next boss' });
  await expect(boss.locator('.route-rival')).toHaveCSS(
    'background-image',
    /rival-office\.webp/,
  );
  await expect(boss).toContainText('Human Resources Goose');
  await expect(boss).toContainText('2 hits · BOUNCE fires a rider');
  const { paper, ink } = await boss.evaluate((node) => ({
    paper: getComputedStyle(node).backgroundColor,
    ink: Array.from(
      node.querySelectorAll('span, b'),
      (label) => getComputedStyle(label).color,
    ),
  }));
  expect(ink.length).toBeGreaterThan(0);
  const background = luminance(paper);
  for (const text of ink) {
    const foreground = luminance(text);
    const contrast =
      (Math.max(foreground, background) + 0.05) /
      (Math.min(foreground, background) + 0.05);
    expect
      .soft(contrast, 'Next boss ' + text + ' on ' + paper)
      .toBeGreaterThanOrEqual(4.5);
  }
  const pick = info.project.name.startsWith('phone') ? 'tap' : 'click';
  const wings = page
    .locator('.relic-card')
    .filter({ hasText: 'Questionable wings' });
  const flips = page
    .locator('.relic-card')
    .filter({ hasText: 'Gymnastics receipt' });
  expect(await wings.innerText()).not.toMatch(/extra panic flaps|\+1 flap/i);
  await expect(wings).toContainText('8% less gravity');
  expect((await wings.innerText()).match(/8%/g)).toHaveLength(1);
  await expect(flips).not.toContainText('+1 flap');
  await page.screenshot({ path: info.outputPath('rack.png') });
  await page.getByRole('button', { name: 'Shop & reroll' })[pick]();
  await wings[pick]();
  const dialog = page.getByRole('dialog', { name: 'Replace a perk' });
  const feather = dialog.getByRole('button', {
    name: 'Replace Featherweight fraud',
  });
  const eyes = dialog.getByRole('button', { name: 'Replace Googly hindsight' });
  await expect(feather).toContainText('wings do nothing');
  await expect(feather.locator('.gained')).toHaveCount(0);
  await expect(eyes.locator('.gained')).toContainText('8% less gravity');
  await expect(dialog).not.toContainText('+1 flap');
  await expect(feather).toHaveAccessibleName(/wings do nothing/);
  await page.screenshot({ path: info.outputPath('swap.png') });
  await eyes[pick]();
  await expect(dialog).toBeHidden();
  await expect(flips).toContainText('90 salvage');
  await expect(wings).toBeDisabled();
  await expect(
    page
      .locator('.equipped-perks')
      .getByText('Questionable wings')
      .locator('..'),
  ).toHaveAttribute('title', /Still one flap/);
  await flips[pick]();
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText('+1 flap');
  await expect(feather).toContainText('wings do nothing');
  await expect(feather).toContainText('Lose 8% less gravity');
  await dialog.getByRole('button', { name: 'Replace Bean propulsion' })[pick]();
  await expect(dialog).toBeHidden();
  const run = await page.evaluate(() => window.__hoof.run);
  expect(run?.passives).toEqual(['confetti', 'feather', 'wings', 'acrobat']);
  expect(run?.salvage).toBe(30);
  expect(errors).toEqual([]);
});

test('resuming a cleared boss approach shows all three perks above Shop including the last power', async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith('phone');
  if (info.project.name === 'phone-landscape')
    await page.setViewportSize({ width: 568, height: 320 });
  else await smallPhone(page, info.project.name);
  const errors = await openArena(page);
  const stop = earnedTour(2, 'classic');
  stop.passives = [];
  stop.ability = 'honk';
  stop.offers = ['rocket', 'beans', 'spring'];
  await page.evaluate((run) => {
    window.__hoof.persist(run);
  }, stop);
  await page.reload();
  const resume = page.getByRole('button', { name: /^RESUME TOUR/ });
  await expect(resume).toBeVisible();
  expect.soft(await resume.innerText()).toContain('Event 2 / 9 cleared');
  await resume.click();
  const cards = page.locator('.relic-card');
  await expect(cards).toHaveCount(3);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await expect(
    page.getByRole('complementary', { name: 'Next boss' }),
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('before-boss.png') });
  const targets = await cards.locator(':scope > b').evaluateAll((buttons) =>
    buttons.map((button) => {
      const b = button.getBoundingClientRect();
      const x = b.x + b.width / 2,
        y = b.y + b.height / 2;
      return {
        label: button.textContent,
        x,
        y,
        hit: button.contains(document.elementFromPoint(x, y)),
      };
    }),
  );
  const power = targets[2];
  if (!power) throw Error('No third card');
  expect(power.label).toContain('Replaces Honk Cannon');
  expect(targets.filter((target) => !target.hit)).toEqual([]);
  if (touch) await page.touchscreen.tap(power.x, power.y);
  else await page.mouse.click(power.x, power.y);
  const pause = page.getByRole('button', { name: 'Pause game' });
  await expect(pause).toBeVisible();
  await expect(page.locator('.event-chip')).toHaveCount(0);
  if (touch) await pause.tap();
  else await pause.click();
  await expect(page.getByRole('dialog').getByRole('heading')).toContainText(
    'Event 3 / 9',
  );
  expect(await page.evaluate(() => window.__hoof.run?.ability)).toBe('spring');
  expect(errors).toEqual([]);
});

test('short portrait preserves swap text and a visible scroll grip reaches the last perk', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 450 });
  const errors = await clippedRack(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const cards = page.locator('.relic-card');
  const overrun = await cards.evaluateAll((rows) =>
    rows.map((node) => Math.max(0, node.scrollWidth - node.clientWidth)),
  );
  expect.soft(overrun).toEqual([0, 0, 0]);
  await page.screenshot({ path: info.outputPath('short-rack.png') });
  const thumb = page.locator('.pitstop .shelf-thumb');
  await expect(thumb).toBeInViewport({ ratio: 1, timeout: 1800 });
  const track = await page.locator('.pitstop .shelf-track').boundingBox();
  if (!track) throw Error('Missing perk scroll track');
  const x = track.x + track.width / 2,
    y = track.y + track.height - 2;
  if (info.project.name.startsWith('phone')) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  const last = cards.filter({ hasText: 'Piano subscription' });
  await expect(last).toBeInViewport({ ratio: 1 });
  await last.click();
  const dialog = page.getByRole('dialog', { name: 'Replace a perk' });
  await expect(dialog).toContainText('Piano subscription');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});

test('Grand Tour paid headline and longest perk names stay clear of Home and the card edge', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const errors = await clippedRack(page);
  await page.evaluate(() => {
    const game = window.__hoof;
    if (!game.run) throw Error('Missing pit stop');
    Object.assign(game.run, {
      campaign: 'grand',
      stage: 16,
      world: 'afterlife',
      rules: 'standard',
      passives: ['loose', 'honey', 'beans', 'piano'],
      offers: ['feather', 'long', 'giblets'],
      rewardTaken: true,
      salvage: 2362,
    });
    game.publish();
  });
  const title = page.getByRole('heading', { name: 'Ready to roll?' });
  await expect(title).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const room = await title.evaluate((heading) => {
    const left = document.querySelector('.topbar .brand');
    const right = document.querySelector('.topbar .header-actions');
    if (!left || !right) throw Error('Missing top bar');
    const b = heading.getBoundingClientRect();
    return Math.min(
      b.left - left.getBoundingClientRect().right,
      right.getBoundingClientRect().left - b.right,
    );
  });
  expect.soft(room).toBeGreaterThanOrEqual(3);
  await page.setViewportSize({ width: 540, height: 300 });
  const card = page.getByRole('button', { name: /Spaghetti BologNEIGHse/ });
  await expect(card).toContainText('90 salvage');
  const edges = await page.locator('.relic-card h3').evaluateAll((rows) =>
    rows.map((text) => {
      const frame = text.closest('button');
      if (!frame) throw Error('Missing price button');
      return (
        frame.getBoundingClientRect().right -
        text.getBoundingClientRect().left -
        text.scrollWidth
      );
    }),
  );
  expect(Math.min(...edges)).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('the two-bounce goal is in sight before choosing a perk', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.evaluate((run) => {
    const c = window.__hoof;
    c.run = run;
    c.screen = 'pitstop';
    c.state.phase = 'title';
    c.publish();
  }, earnedTour(13));
  const task = page.locator('.pit-goal');
  await expect(task).toContainText('2 bounces');
  for (const [width, height] of [
    [812, 375],
    [320, 450],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(task).toBeInViewport({ ratio: 1 });
    if (width === 812)
      expect(await task.innerText()).toMatch(/320 M \+ 2 BOUNCES/);
  }
  expect(errors).toEqual([]);
});

test('a reroll on a short landscape phone exposes each new name and action while shopping', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const errors = await clippedRack(page);
  const press = info.project.name.startsWith('phone') ? 'tap' : 'click';
  const toggle = page.getByRole('button', { name: 'Shop & reroll' });
  const reroll = page.getByRole('button', { name: /^Reroll/ });
  const names = page.locator('.relic-card h3');
  const previous = await names.allTextContents();
  await toggle[press]();
  await reroll[press]();
  await expect(page.locator('.pocket-money')).toHaveText('95');
  expect(await names.allTextContents()).not.toEqual(previous);
  await expect(reroll).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('rerolled.png') });
  const labels = page.locator('.relic-card h3, .relic-card > b');
  const visible = () =>
    labels.evaluateAll((rows) => {
      const viewport = document
        .querySelector('.pitstop-content')
        ?.getBoundingClientRect();
      if (!viewport) throw Error('No rack');
      return rows.filter((name) => {
        const b = name.getBoundingClientRect();
        return b.top >= viewport.top && b.bottom <= viewport.bottom;
      }).length;
    });
  expect.soft(await visible()).toBe(6);
  await toggle[press]();
  await expect(reroll).toBeHidden();
  expect(await visible()).toBe(6);
  expect(await page.evaluate(() => window.__hoof.run?.rewardTaken)).toBe(false);
  expect(errors).toEqual([]);
});
