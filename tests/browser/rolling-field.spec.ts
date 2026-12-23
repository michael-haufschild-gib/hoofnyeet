import { expect, test, type Page } from './fixtures';
import { frozenRunway } from './inputs';

async function firstLanding(page: Page) {
  const errors = await frozenRunway(page);
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(async () => {
    const path = '/lib/game/simulation.ts';
    const {
      stepGame,
      applyCrashFrame,
    }: typeof import('../../lib/game/simulation') = await import(path);
    const c = window.__hoof,
      s = c.state;
    for (let i = 0; i < 2400 && s.phase !== 'landing'; i++) stepGame(s);
    if (s.phase !== 'landing' || !c.physics) throw Error('No landing');
    c.crash = new c.physics(s);
    const w = c.crash.snapshot();
    if (!w.show?.rolling) throw Error('Missing rolling controls');
    applyCrashFrame(s, w);
    c.publish();
    const r = c.renderer;
    r.draw(s, 0, s.time);
    // Move only the painting. The last solver coordinates must not become
    // fixed tap targets while the camera and the character move apart.
    const place = (id: number | undefined, x: number) => {
      const skin = id === undefined ? undefined : r.bodySprites.get(id);
      if (!skin?.isRenderable) throw Error('Missing pony');
      skin.position.copyFrom(r.actors.toLocal({ x: r.w * x, y: r.h * 0.6 }));
    };
    place(w.headId, 0.62);
    place(w.bodies.find((b) => b.part === 'torso')?.id, 0.83);
    r.app.render();
  });
  return errors;
}

test('rolling touch follows each half except on Buttercup herself', async ({
  page,
}, info) => {
  test.skip(!info.project.use.hasTouch, 'Native touch');
  const errors = await firstLanding(page);
  const field = await page.locator('canvas').boundingBox();
  if (!field) throw Error('Missing playfield');
  const presses = await page.evaluateHandle(() => {
    const held: string[] = [];
    window.addEventListener('pointerdown', () => {
      held.push(...window.__hoof.held);
    });
    return held;
  });
  const tap = (x: number, y: number) =>
    page.touchscreen.tap(field.x + x * field.width, field.y + y * field.height);
  await tap(0.13, 0.44);
  await tap(0.87, 0.44);
  await tap(0.62, 0.6);
  await tap(0.83, 0.6);
  await tap(0.87, 0.44);

  // The same empty right-side tap must never spend an archived bank.
  await page.evaluate(() => {
    const c = window.__hoof;
    if (!c.physics) throw Error('Missing course');
    c.crash?.dispose();
    c.state.contentVersion = 10;
    c.crash = new c.physics(c.state);
    c.state.wreck = c.crash.snapshot();
    if (!c.state.wreck.show?.bank || c.state.wreck.show.rolling)
      throw Error('Missing classic bank');
    c.publish();
  });
  await tap(0.87, 0.44);
  const left = expect.stringMatching(/^field-\d+-primary$/);
  const right = expect.stringMatching(/^field-\d+-secondary$/);
  expect(await presses.jsonValue()).toEqual([
    left,
    right,
    left,
    left,
    right,
    left,
  ]);
  expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([]);
  expect(errors).toEqual([]);
});
