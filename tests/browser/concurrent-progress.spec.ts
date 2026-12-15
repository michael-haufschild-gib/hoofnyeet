import { earnedTour } from '../support/earned-tour';
import { expect, openArena, test, type Page } from './fixtures';

test.use({ preload: false });

async function titles(page: Page) {
  const errors = await openArena(page);
  const peer = await page.context().newPage();
  const peerErrors = await openArena(peer);
  return { peer, errors, peerErrors };
}

async function advance(owner: Page, events: number) {
  await owner.evaluate((checkpoint) => {
    window.__hoof.persist(checkpoint);
    window.__hoof.publish();
  }, earnedTour(events));
}

function resume(page: Page) {
  return page.getByRole('button', { name: /^RESUME TOUR/ });
}

async function review(page: Page) {
  await page.getByRole('button', { name: 'New tour', exact: true }).click();
  return page.getByRole('dialog', { name: 'Retire this tour?' });
}

test('another tab reaching the next stop invalidates the retirement slip on screen', async ({
  page,
}) => {
  const { peer, errors, peerErrors } = await titles(page);
  await advance(page, 16);
  await expect(resume(peer)).toContainText('Event 16');
  const slip = await review(peer);
  const replace = slip.getByRole('button', { name: 'Start over' });
  await expect(replace).toBeEnabled();
  await advance(page, 17);
  await expect(slip).toContainText('Your saved tour changed');
  await expect(replace).toBeDisabled();
  await slip.getByRole('button', { name: 'Keep tour' }).click();
  await peer.reload();
  await expect(resume(peer)).toContainText('Event 17');
  await resume(peer).click();
  await expect(peer.locator('.pitstop')).toBeVisible();
  expect(await peer.evaluate(() => window.__hoof.run?.history.length)).toBe(17);
  expect([...errors, ...peerErrors]).toEqual([]);
});

test('Home and mute in a stale pit stop cannot undo a confirmed restart', async ({
  page,
}) => {
  const { peer, errors, peerErrors } = await titles(page);
  await advance(page, 8);
  await resume(peer).click();
  await expect(peer.locator('.pitstop')).toBeVisible();
  const slip = await review(page);
  await slip.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('.route-card')).toHaveCount(2);
  await peer.getByRole('button', { name: 'Hoof and Yeet home' }).click();
  await peer.getByRole('button', { name: 'Mute sound' }).click();
  await page.reload();
  await expect(resume(page)).toContainText('Event 1 / 9');
  await expect(
    page.getByRole('button', { name: 'Enable sound' }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.__hoof.save.run?.score)).toBe(0);
  expect([...errors, ...peerErrors]).toEqual([]);
});

test('a displaced briefing offers a working reload before another attempt can start', async ({
  page,
}) => {
  const { peer, errors, peerErrors } = await titles(page);
  await page.getByRole('button', { name: 'PLAY TOUR' }).click();
  await resume(peer).click();
  const route = peer.locator('.route-card').first();
  await expect(route).toBeVisible();
  await advance(page, 6);
  await route.click();
  const recovery = peer.getByRole('alert').filter({ hasText: 'another tab' });
  await expect(recovery).toBeVisible();
  expect(await peer.evaluate(() => window.__hoof.graphics === undefined)).toBe(
    true,
  );
  await recovery.getByRole('button', { name: 'TRY AGAIN' }).click();
  await expect(resume(peer)).toContainText('Event 6');
  expect([...errors, ...peerErrors]).toEqual([]);
});
