import { expect, test, type Page } from './fixtures';
import { earnedTour } from '../support/earned-tour';

import {
  course,
  location,
  press,
  scoreWithoutSpins,
  stage,
} from './result-field';

// The same screen positions hit the pads during play and the two
// outer links after the score appears.
async function lastBounce(page: Page, project: string) {
  const errors = await course(page);
  const tap = press(page, project.startsWith('phone'));
  const left = await location(page, /^Replay$/);
  const right = await location(page, /^Share$/);
  const next = await location(page, /^NEXT$/);
  await stage(page, false);
  await tap(left);
  return { errors, tap, left, right, next };
}

test('Quick Play shows the judges above both replay choices without a swipe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { errors } = await scoreWithoutSpins(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    if (!c.run) throw Error('Missing course');
    c.run = { ...c.run, mode: 'quick', stage: 0, status: 'won' };
    c.newGear = ['piano', 'acrobat'];
    c.newStamps = ['farm:flight', 'farm:crash'];
    c.publish();
    await document.fonts.ready;
  });
  await expect(page.locator('.quick-options')).toBeVisible();
  await expect(page.locator('.routine-summary')).toBeInViewport({
    ratio: 0.99,
  });
  expect(errors).toEqual([]);
});

test('results keep touch links clear with a fresh stamp beside Replay', async ({
  page,
}) => {
  const errors = await course(page);
  for (const [width, height] of [
    [320, 450],
    [375, 667],
    [510, 579],
    [550, 550],
    [568, 320],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (width === 510) {
      await page.evaluate(() => {
        const c = window.__hoof;
        c.newStamps = ['farm:flight', 'farm:crash'];
        c.publish();
      });
      await expect(page.locator('.mail-receipt')).toContainText('+2 stamps');
    }
    const buttons = page.locator('.result-links button');
    await expect(buttons).toHaveCount(3);
    for (const button of await buttons.all()) {
      const size = await button.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return {
          tap: b.height,
          extra: el.scrollWidth - el.clientWidth,
          hit: el.contains(
            document.elementFromPoint(
              b.left + b.width / 2,
              b.top + b.height / 2,
            ),
          ),
        };
      });
      const label = width + '×' + height + ' ' + (await button.innerText());
      expect.soft(size.extra, label).toBeLessThanOrEqual(1);
      expect.soft(size.tap, label).toBeGreaterThanOrEqual(38);
      expect.soft(size.hit, label).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('the final alternating taps stay with the wreck and an intentional Next works at once', async ({
  page,
}, info) => {
  const { errors, tap, left, right, next } = await lastBounce(
    page,
    info.project.name,
  );
  await tap(right);
  await tap(left);
  await stage(page, true);
  // Continue alternating even after the card has finished bouncing in.
  await tap({ x: right.x - 3, y: right.y + 3 });
  for (const aim of [left, right, left, right]) {
    await page.waitForTimeout(215);
    await tap(aim);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.verdict-stage')).toBeVisible();
  await tap(next);
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a pause between the last two play taps cannot leak a fast switch across settlement', async ({
  page,
}, info) => {
  const { errors, tap, left, right } = await lastBounce(
    page,
    info.project.name,
  );
  await tap(right);
  await page.waitForTimeout(850);
  await tap(left);
  await stage(page, true);
  await tap(right);
  await page.waitForTimeout(135);
  expect(await page.getByRole('dialog').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('a long one-thumb mash stays on the scorecard until the thumb moves or stops', async ({
  page,
}, info) => {
  const { errors, tap, right, next } = await lastBounce(
    page,
    info.project.name,
  );
  await tap(right);
  await tap(right);
  await stage(page, true);
  for (let i = 0; i < 8; i++) {
    await tap(right);
    expect(await page.getByRole('dialog').count()).toBe(0);
    await page.waitForTimeout(135);
  }
  await tap(next);
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  expect(errors).toEqual([]);
});

test('swapping two pads on the first result frame does not open a dialog', async ({
  page,
}, info) => {
  const errors = await course(page);
  await page.setViewportSize({ width: 812, height: 375 });
  const tap = press(page, info.project.name.startsWith('phone'));
  const share = page.getByRole('button', { name: /^Share$/ });
  await expect(share).toBeInViewport({ ratio: 1 });
  const right = await location(page, /^Share$/);
  const left = { x: 169, y: right.y + 12 };
  await stage(page, false);
  for (let i = 0; i < 4; i++) {
    await tap(left);
    await page.waitForTimeout(61);
  }
  await stage(page, true);
  await tap(right);
  await page.waitForTimeout(135);
  expect(await page.getByRole('dialog').count()).toBe(0);
  await page.waitForTimeout(500);
  await tap(right);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('continued field taps cannot launch the interview, but keyboard access remains immediate', async ({
  page,
}, info) => {
  const errors = await course(page);
  const tap = press(page, info.project.name.startsWith('phone'));
  const mic = await location(page, /^Interview /);
  const line = page.locator('#interview-answer');
  const quote = await line.innerText();
  await stage(page, false);
  await tap(mic);
  await tap(mic);
  await stage(page, true);
  await tap(mic);
  await expect(line).toHaveText(quote);
  await page.getByRole('button', { name: /^Interview / }).press('Enter');
  await expect(line).not.toHaveText(quote);
  const answer = await line.innerText();
  await tap(mic);
  await expect(line).not.toHaveText(answer);
  expect(errors).toEqual([]);
});

test('the same thumb can deliberately hit Next after a short pause', async ({
  page,
}, info) => {
  const errors = await course(page);
  const tap = press(page, info.project.name.startsWith('phone'));
  const next = await location(page, /^NEXT$/);
  await stage(page, false);
  await tap(next);
  await tap(next);
  await stage(page, true);
  await tap(next);
  await expect(page.locator('.verdict-stage')).toBeVisible();
  await page.waitForTimeout(500);
  await tap(next);
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  expect(errors).toEqual([]);
});

test('two thumbs at a casual pace can double tap one pad before switching back', async ({
  page,
}, info) => {
  const { errors, tap, left, right, next } = await lastBounce(
    page,
    info.project.name,
  );
  // A slow render preceded the pair. Only the fresh taps define the rhythm.
  await page.waitForTimeout(860);
  await tap(right);
  await page.waitForTimeout(475);
  await tap(right);
  await stage(page, true);
  await page.waitForTimeout(380);
  await tap(left);
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('results');
  await page.waitForTimeout(490);
  await tap(right);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tap(next);
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  expect(errors).toEqual([]);
});

test('field taps cannot send the scorecard Home but keyboard activation still works', async ({
  page,
}, info) => {
  const errors = await course(page);
  const tap = press(page, info.project.name.startsWith('phone'));
  const home = await location(page, /Hoof and Yeet home/);
  await stage(page, false);
  await tap(home);
  await tap(home);
  await stage(page, true);
  await tap(home);
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('results');
  await page.getByRole('button', { name: 'Hoof and Yeet home' }).press('Enter');
  await expect(page.locator('.arena.screen-home')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a held press cannot focus or click a new result on release', async ({
  page,
}, info) => {
  const errors = await course(page);
  const replay = await location(page, /^Replay$/);
  // Chromium exposes separate native touch down and up through CDP.
  const contact =
    info.project.name === 'phone-landscape'
      ? await page.context().newCDPSession(page)
      : null;
  await stage(page, false);
  await page.locator('canvas').focus();
  await page.keyboard.down('Space');
  if (contact) {
    await contact.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...replay, id: 1 }],
    });
  } else {
    await page.mouse.move(replay.x, replay.y);
    await page.mouse.down();
  }
  await stage(page, true);
  if (contact) {
    await contact.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await contact.detach();
  } else await page.mouse.up();
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('results');
  await page.keyboard.up('Space');
  expect(await page.evaluate(() => window.__hoof.screen)).toBe('results');
  await press(page, info.project.name.startsWith('phone'))(replay);
  await expect(
    page.getByRole('slider', { name: 'Replay timeline' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

async function showKit(page: Page, run: ReturnType<typeof earnedTour>) {
  const errors = await course(page);
  await page.evaluate((earned) => {
    const c = window.__hoof;
    c.run = earned;
    c.state.world = earned.world;
    c.publish();
  }, run);
  return errors;
}

test('a full build can go straight from results to the next gallop without spending the pick on the final taps', async ({
  page,
}, info) => {
  const run = earnedTour(5);
  const errors = await showKit(page, run);
  const keep = page.getByRole('button', { name: 'KEEP KIT', exact: true });
  await expect(keep).toContainText('Skip free pick');
  const tap = press(page, info.project.name.startsWith('phone'));
  const where = await location(page, /^KEEP KIT$/);
  const next = await location(page, /^NEXT$/);
  await stage(page, false);
  await tap(where);
  await tap(next);
  await stage(page, true);
  await tap(where);
  await expect(keep).toBeVisible();
  await page.evaluate(() => window.__hoof.setExporting(false));
  await keep.press('Enter');
  await expect(page.locator('.arena.screen-game')).toBeVisible();
  await expect(page.locator('.play-caption')).toHaveText(
    '“Go on, birthday boy. Blow me.”',
  );
  await expect(page.locator('canvas')).toBeFocused();
  const saved = await page.evaluate(() => window.__hoof.run);
  expect(saved).toMatchObject({
    passives: run.passives,
    ability: run.ability,
    salvage: run.salvage,
    score: run.score,
    stage: 5,
    status: 'playing',
  });
  expect(errors).toEqual([]);
});

test('Next still opens the free choices when Keep kit is available', async ({
  page,
}) => {
  const errors = await showKit(page, earnedTour(6));
  await expect(
    page.getByRole('button', { name: 'KEEP KIT', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'NEXT', exact: true }).click();
  await expect(page.locator('.arena.screen-pitstop')).toBeVisible();
  await expect(page.locator('.relic-card:enabled').first()).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.run?.rewardTaken)).toBe(false);
  expect(errors).toEqual([]);
});

test('keeping the kit at the end of the leg still asks for the next world', async ({
  page,
}) => {
  const errors = await showKit(page, earnedTour(6));
  await page.getByRole('button', { name: 'KEEP KIT', exact: true }).click();
  await expect(page.locator('.route-card').first()).toBeFocused();
  expect(await page.evaluate(() => window.__hoof.frames.length)).toBe(0);
  expect(errors).toEqual([]);
});
