import { test, expect, openStudio } from './fixtures';
import { writeProof } from './proof';
import type { GameState } from '../../lib/game/simulation';
import type { CarnageEffects } from '../../lib/game/effects/slapstick/carnage-effects';
import type { Sprite, Graphics } from 'pixi.js';

test('encore artwork is world-lazy and GPU-resident before a course is ready', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (r) => {
    if (/\/(organ-cart|lunar-blender|soul-toaster)\.webp/.test(r.url()))
      requested.push(r.url().split('/').at(-1)!);
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  expect(requested).toEqual([]);
  for (const [world, expected] of [
    ['farm', []],
    ['candy', ['organ-cart.webp']],
    ['moon', ['organ-cart.webp', 'lunar-blender.webp']],
    [
      'afterlife',
      ['organ-cart.webp', 'lunar-blender.webp', 'soul-toaster.webp'],
    ],
  ] as const) {
    await page.evaluate(async (world) => {
      const c = window.__hoof;
      c.setExporting(true);
      await c.renderer.prepareLevel(world, 'buttercup');
    }, world);
    expect(requested).toEqual(expected);
    expect(
      await page.evaluate(
        () => window.__hoof.renderer.app.renderer.prepare.getQueue().length,
      ),
    ).toBe(0);
  }
});

test('six encores retain the original cartoons, animate recorded poses and clear on retry', async ({
  page,
}, info) => {
  test.setTimeout(100000);
  const errors = await openStudio(page);
  const report = await page.evaluate(async () => {
    const c = window.__hoof,
      r = c.renderer;
    c.setExporting(true);
    const path = '/tests/support/dignified.ts';
    const { dignifiedLanding }: typeof import('../support/dignified') =
      await import(path);
    const effects = (
      r as unknown as {
        carnageEffects: Pick<CarnageEffects, 'stats'> & {
          pool: Sprite[];
          encoreInk: Graphics;
          encore: { behind: Graphics };
        };
      }
    ).carnageEffects;
    const rows = [],
      pictures = [];
    const actors = () =>
      effects.pool.filter((p) => p.visible && p.label.startsWith('encore-'));
    let state: GameState;
    for (const world of [
      'farm',
      'candy',
      'carnival',
      'office',
      'moon',
      'afterlife',
    ] as const) {
      await r.prepareLevel(world, 'buttercup');
      for (const gentle of [false, true]) {
        r.gentle = r.reduced = gentle;
        for (const seed of [31, 91, 125]) {
          for (const age of [1.2, 2.52, 3.9, 5.18]) {
            state = dignifiedLanding(world, age, 'new-landing', {
              seed,
              encore: 1,
            });
            r.reset();
            r.draw(state, 0, state.time);
            const before = JSON.stringify(state),
              live = r.canvas.toDataURL();
            const count = actors().length;
            const old = effects.pool.filter(
              (p) => p.visible && p.label.startsWith('sideshow-'),
            ).length;
            const feet = actors()
              .filter((p) =>
                [
                  'encore-organ-cart',
                  'encore-lunar-blender',
                  'encore-soul-toaster',
                ].includes(p.label),
              )
              .map((p) => p.y + (0.983 - 0.5) * p.height);
            const machines = actors()
              .filter((p) =>
                [
                  'encore-organ-cart',
                  'encore-lunar-blender',
                  'encore-soul-toaster',
                ].includes(p.label),
              )
              .map((p) => {
                const b = p.getBounds();
                return [b.minX, b.maxX, r.w];
              });
            r.draw(state, 1, 100);
            const frozen = r.canvas.toDataURL() === live;
            r.reset();
            r.draw({ ...state, time: 90 }, 0, 90);
            rows.push({
              world,
              gentle,
              seed,
              age,
              count,
              old,
              feet,
              machines,
              frozen,
              replay: r.canvas.toDataURL() === live,
              immutable: before === JSON.stringify(state),
              pool: effects.stats().allocatedSprites,
              used: effects.stats().visibleSprites,
            });
            if (seed === 31 && (age === 3.9 || age === 5.18))
              pictures.push({ world, gentle, age, data: live });
          }
        }
      }
      // Only footage with the new receipt gains the supporting subplot.
      state!.wreck!.carnage!.cues[0].encore = undefined;
      r.reset();
      r.draw(state!, 0, state!.time);
      if (actors().length)
        throw new Error('legacy footage acquired encore actors');
    }
    r.reset();
    return {
      rows,
      pictures,
      cleared:
        !effects.pool.some((p) => p.visible) &&
        effects.encoreInk.getLocalBounds().width === 0 &&
        effects.encore.behind.getLocalBounds().width === 0,
    };
  });
  for (const row of report.rows) {
    const name = `${row.world}/${row.gentle}/${row.seed}/${row.age}`;
    expect(row.count, name).toBeGreaterThan(1);
    expect(row.old, name).toBeGreaterThan(1);
    expect(row.frozen, name).toBe(true);
    expect(row.replay, name).toBe(true);
    expect(row.immutable, name).toBe(true);
    expect(row.pool).toBe(192);
    expect(row.used).toBeLessThanOrEqual(192);
    for (const foot of row.feet) {
      expect(foot, name).toBeLessThan(1);
      expect(foot, name).toBeGreaterThan(-5);
    }
    for (const [left, right, width] of row.machines) {
      expect(left, name).toBeGreaterThan(8);
      expect(right, name).toBeLessThan(width - 8);
    }
  }
  for (const shot of report.pictures)
    await writeProof(
      `output/playwright/polish-20260910/encore-${info.project.name}-${shot.world}-${shot.gentle ? 'gentle' : 'normal'}-${shot.age}.png`,
      Buffer.from(shot.data.split(',')[1], 'base64'),
    );
  expect(report.cleared).toBe(true);
  expect(errors).toEqual([]);
});
