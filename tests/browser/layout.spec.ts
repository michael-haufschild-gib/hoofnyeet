import {
  test,
  expect,
  openTitleAt,
  tourViewports,
  type Page,
} from './fixtures';
import type { WebGLRenderer } from 'pixi.js';
import type { WorldId } from '../../lib/game/content';

async function visibleAction(page: Page, selector: string) {
  const bounds = await page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect(),
      arena = document.querySelector('.arena')!.getBoundingClientRect();
    const owner = document.elementFromPoint(
      r.x + r.width / 2,
      r.y + r.height / 2,
    );
    return {
      top: r.top,
      bottom: r.bottom,
      arenaTop: arena.top,
      arenaBottom: arena.bottom,
      owned: !!owner && el.contains(owner),
      pageHeight: document.documentElement.scrollHeight,
      viewportHeight: innerHeight,
      pageScroll: scrollY,
    };
  });
  expect(bounds.pageHeight).toBeLessThanOrEqual(bounds.viewportHeight + 1);
  expect(bounds.pageScroll).toBe(0);
  expect(bounds.top).toBeGreaterThanOrEqual(bounds.arenaTop);
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.arenaBottom - 4);
  expect(bounds.owned, JSON.stringify(bounds)).toBe(true);
}

test('menus keep primary actions visible and flight keeps the whole landing plane in frame', async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const sizes: [number, number][] =
    info.project.name === 'chromium'
      ? [
          [1280, 720],
          [1366, 768],
          [1440, 900],
          [1920, 1080],
          [1024, 600],
          [1280, 600],
        ]
      : info.project.name === 'phone'
        ? [
            [390, 844],
            [375, 667],
          ]
        : info.project.name === 'phone-landscape'
          ? [[915, 412]]
          : [
              [1280, 720],
              [1440, 900],
            ];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [width, height] of sizes) {
    await openTitleAt(page, width, height);
    await visibleAction(page, '.home-actions > .start-button');
    await page.getByRole('button', { name: /^(PLAY TOUR|New tour)/ }).click();
    for (const act of [0, 1, 2]) {
      await page.evaluate((act) => {
        const c = window.__hoof;
        c.run!.stage = act * 3;
        c.run!.world = ['farm', 'carnival', 'moon'][act] as WorldId;
        c.publish();
      }, act);
      await expect(page.locator('.route-card h3').first()).toHaveText(
        ['Borrowed Farm', 'Carnage Carnival', 'Cheese Moon'][act],
      );
      await page.waitForFunction(() => {
        const images = [
          ...document.querySelectorAll<HTMLImageElement>('.route-card img'),
        ];
        return (
          images.length === 2 &&
          images.every((image) => image.complete && image.naturalWidth > 0)
        );
      });
      await visibleAction(page, '.route-card:first-child');
      await visibleAction(page, '.route-card:last-child');
      expect(
        await page
          .locator('.planning-screen')
          .evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      for (const card of await page.locator('.route-card').all()) {
        const clipped = await card.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return Array.from(el.querySelectorAll('h3,p,small')).some(
            (child) => child.getBoundingClientRect().bottom > r.bottom - 3,
          );
        });
        expect(clipped, `${width}x${height}, act ${act}`).toBe(false);
      }
      if (act === 1)
        await page.screenshot({
          path: `output/playwright/fit-${info.project.name}-${width}-${height}-routes.png`,
        });
    }
    await page.evaluate(() => {
      const c = window.__hoof;
      c.screen = 'pitstop';
      c.run!.status = 'pitstop';
      c.run!.offers = ['blackhole', 'wings', 'ghostly'];
      c.run!.rewardTaken = true;
      c.publish();
    });
    await visibleAction(page, '.pitstop-tools .start-button');
    await page.screenshot({
      path: `output/playwright/fit-${info.project.name}-${width}-${height}-pitstop.png`,
    });
    await page.evaluate(() => {
      const c = window.__hoof;
      c.setExporting(true);
      Object.assign(c.state, {
        phase: 'flight',
        launched: true,
        world: 'farm',
        x: 3500,
        y: -800,
        vx: 600,
        vy: -300,
        distance: 230,
      });
      c.screen = 'game';
      c.renderer.reset();
      c.publish();
    });
    await page.waitForTimeout(100);
    for (const altitude of [80, 500, 1200, 1900, 600, 0]) {
      const frame = await page.evaluate((altitude) => {
        const c = window.__hoof;
        c.state.y = -altitude;
        c.renderer.draw(c.state, 1 / 60, c.state.time);
        const r = c.renderer;
        const ground = r.h * 0.58 + (0 - r.cameraY) * r.zoom;
        // Terrain must cover the far right as well as the camera's centre.
        const gl = (r.app.renderer as WebGLRenderer).gl;
        const pixel = new Uint8Array(4);
        gl.readPixels(
          Math.floor(r.canvas.width * 0.96),
          Math.floor(((r.h - ground - 30) / r.h) * r.canvas.height),
          1,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixel,
        );
        return {
          ground,
          covered: [r.w * 0.96, r.w - 1].every((x) =>
            r.terrain.children.some(
              (tile) =>
                tile.visible && tile.getBounds().containsPoint(x, ground + 30),
            ),
          ),
          height: r.h,
          top: r.framing!.subjectTop,
          safeTop: r.framing!.safeTop,
          pixel: Array.from(pixel),
        };
      }, altitude);
      expect(frame.ground).toBeLessThan(frame.height - 35);
      expect(frame.ground).toBeGreaterThan(frame.height * 0.65);
      expect(frame.top).toBeGreaterThanOrEqual(frame.safeTop - 0.1);
      expect(frame.covered, `${width}×${height} at ${altitude}`).toBe(true);
      expect(frame.pixel[3]).toBe(255);
      // Both gold road highlights and green grass have blue as their weakest channel.
      expect(
        frame.pixel[2],
        'far-right ground must not expose the blue sky',
      ).toBeLessThan(Math.min(frame.pixel[0]!, frame.pixel[1]!));
      if (altitude === 500)
        await page.screenshot({
          path: `output/playwright/fit-${info.project.name}-${width}-${height}-flight.png`,
        });
    }
    const controls = await page.locator('.play-controls').boundingBox();
    expect(controls!.y + controls!.height).toBeLessThanOrEqual(height);
    await page.evaluate(() => {
      const c = window.__hoof;
      c.state.phase = 'results';
      c.screen = 'results';
      c.run!.status = 'pitstop';
      c.publish();
    });
    await page.waitForTimeout(400);
    await visibleAction(page, '.result-main-actions .start-button');
    await visibleAction(page, '.result-links button:last-child');
    expect(
      await page
        .locator('.result-screen')
        .evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: `output/playwright/fit-${info.project.name}-${width}-${height}-results.png`,
    });
  }
  expect(errors).toEqual([]);
});

test('close-up replay distance markers remain inside the action above captions', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium');
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const frames = await page.evaluate(async () => {
    const simPath = '/lib/game/simulation.ts';
    const crashPath = '/lib/game/crash.ts';
    const sim = await import(simPath);
    const physics = await import(crashPath);
    const c = window.__hoof;
    const r = c.renderer;
    c.setExporting(true);
    const s = sim.createGame();
    Object.assign(s, {
      phase: 'landing',
      world: 'farm',
      launched: true,
      x: sim.TRACK.trampoline + 3000,
      impactX: sim.TRACK.trampoline + 3000,
      flightDistance: 300,
      vx: 500,
      vy: 400,
      landing: 'ballet',
      reactive: true,
    });
    const crash = new physics.CrashWorld(s);
    s.wreck = crash.snapshot();
    const frames = [];
    for (const [width, height] of [
      [720, 1160],
      [1280, 620],
      [915, 260],
      [390, 734],
      [320, 435],
    ]) {
      r.resize(width, height, 0);
      r.reset();
      r.draw(s, 1, 0);
      const jump = r.landingLabel.getBounds();
      const labels = r.labels
        .filter((p) => p.visible && /^\d+ m$/.test(p.text))
        .map((p) => {
          const b = p.getBounds();
          return {
            text: p.text,
            top: b.minY,
            bottom: b.maxY,
            inside: b.maxX > 0 && b.minX < width,
            clear: !b.rectangle.intersects(jump.rectangle),
          };
        })
        .filter((p) => p.inside);
      frames.push({ width, height, labels, ground: r.framing!.ground });
    }
    crash.dispose();
    return frames;
  });
  for (const frame of frames) {
    expect(frame.labels.length, JSON.stringify(frame)).toBeGreaterThan(0);
    expect(frame.labels.map((sign) => sign.text)).toContain('300 m');
    for (const label of frame.labels) {
      expect(label.clear).toBe(true);
      expect(label.top).toBeGreaterThan(frame.ground);
      expect(label.bottom).toBeLessThanOrEqual(frame.height - 10);
    }
  }
});

test('a completed tour with all equipment slots keeps replay and sharing visible without scrolling', async ({
  page,
}, info) => {
  test.skip(
    !['chromium', 'phone', 'phone-landscape'].includes(info.project.name),
  );
  const sizes = tourViewports(info.project.name);
  for (const [width, height] of sizes) {
    await openTitleAt(page, width, height);
    await page.getByRole('button', { name: /^(PLAY TOUR|New tour)/ }).click();
    await page.evaluate(() => {
      const c = window.__hoof;
      c.setExporting(true);
      Object.assign(c.run!, {
        stage: 8,
        world: 'afterlife',
        passives: ['beans', 'tailwind', 'heavy', 'rubber'],
        ability: 'spring',
        score: 93592,
        status: 'won',
      });
      Object.assign(c.state, {
        phase: 'results',
        launched: true,
        distance: 891.9,
        havoc: 3555,
        style: 950,
        landing: 'cartwheel',
      });
      c.state.wreck = {
        bodies: [],
        time: 10,
        kicks: 0,
        abilityReady: false,
        abilityAge: 10,
        focusX: 0,
        focusY: 0,
        havoc: 3555,
        bossHits: 14,
        caption: 'BOSS LIABILITY: 14 CONFIRMED INCIDENTS.',
        synergy: '',
      };
      c.screen = 'results';
      c.newHats = ['party'];
      c.publish();
    });
    await page.waitForTimeout(450);
    await visibleAction(page, '.result-main-actions .start-button');
    for (const button of await page.locator('.result-links button').all()) {
      const fit = await button.evaluate((element) => {
        const b = element.getBoundingClientRect();
        const panel = element.closest('.result-screen')!;
        const r = panel.getBoundingClientRect();
        const owner = document.elementFromPoint(
          b.x + b.width / 2,
          b.y + b.height / 2,
        );
        return {
          visible: !!owner && element.contains(owner),
          bottom: b.bottom,
          panelBottom: r.bottom,
          overflow: panel.scrollHeight - panel.clientHeight,
        };
      });
      expect(fit.visible, `${width}x${height} ${JSON.stringify(fit)}`).toBe(
        true,
      );
      expect(fit.bottom).toBeLessThanOrEqual(fit.panelBottom - 3);
      expect(fit.overflow).toBeLessThanOrEqual(1);
    }
    await page.screenshot({
      path: `output/playwright/full-tour-results-${width}x${height}.png`,
    });
  }
});
