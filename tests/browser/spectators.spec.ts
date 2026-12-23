import { test, expect, openStudio } from './fixtures';
import { streamFrames } from './proof';
import type { Graphics, Sprite } from 'pixi.js';
import {
  WORLDS as courses,
  type WorldDefinition,
} from '../../lib/game/content';

test('each world keeps its original reactions and adds a recorded, grounded spectator disaster', async ({
  page,
}, info) => {
  // Each world performs 30 full-buffer readbacks, ten replay checks and
  // six still encodes. Allow eight seconds on a shared GPU plus page setup.
  test.setTimeout(15_000 + courses.length * 8_000);
  const artRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/carnage/')) artRequests.push(r.url());
  });
  const errors = await openStudio(page);
  expect(artRequests).toEqual([]);
  await streamFrames(page, info, 'sideshow');
  const proof = await page.evaluate(async () => {
    const contentPath = '/lib/game/content.ts',
      supportPath = '/tests/support/dignified.ts';
    const { WORLDS } = await import(contentPath);
    const { dignifiedLanding }: typeof import('../support/dignified') =
      await import(supportPath);
    const c = window.__hoof;
    c.setExporting(true);
    const r = c.renderer;
    const effects = (
      r as unknown as {
        carnageEffects: {
          pool: Sprite[];
          spectatorInk: Graphics;
          stats(): { allocatedSprites: number; visibleSprites: number };
        };
      }
    ).carnageEffects;
    const reducedRest: { world: string; stable: boolean }[] = [];
    const rows: {
      world: string;
      actors: number;
      originals: number;
      replay: boolean;
      freeze: boolean;
      immutable: boolean;
      bounds: number[];
      pool: number;
    }[] = [];
    for (const world of WORLDS as WorldDefinition[]) {
      await r.loadWorld(world.id);
      for (const gentle of [false, true]) {
        r.gentle = gentle;
        r.reduced = gentle;
        for (const age of [0.75, 1.65, 2.7, 4.7, 5.5]) {
          const s = dignifiedLanding(world.id, age, 'sideshow-contact');
          r.reset();
          r.draw(s, 0, s.time);
          const matches = window.__freezeFrame();
          const live =
            !gentle || age === 4.7
              ? r.canvas.toDataURL('image/webp', 0.87)
              : undefined;
          const count = effects.pool.filter(
            (p) => p.visible && p.label.startsWith('sideshow-'),
          ).length;
          const original = effects.pool.filter(
            (p) =>
              p.visible && ['carnage-sheep', 'carnage-goose'].includes(p.label),
          ).length;
          const bounds = effects.spectatorInk.getLocalBounds();
          const before = JSON.stringify(s);
          r.draw(s, 0.5, s.time);
          const freeze = matches();
          r.reset();
          r.draw({ ...s, time: 88, sceneTime: s.time }, 0, 88);
          rows.push({
            world: world.id,
            actors: count,
            originals: original,
            replay: matches(),
            freeze,
            immutable: JSON.stringify(s) === before,
            bounds: [bounds.minX, bounds.maxX, bounds.minY, bounds.maxY],
            pool: effects.stats().allocatedSprites,
          });
          if (gentle && age === 4.7) {
            const actors = () =>
              JSON.stringify(
                effects.pool
                  .filter((p) => p.visible && p.label.startsWith('sideshow-'))
                  .map((p) => [
                    p.label,
                    p.x,
                    p.y,
                    p.width,
                    p.height,
                    p.rotation,
                  ]),
              );
            const rest = actors();
            r.draw(
              {
                ...s,
                time: s.time + 0.15,
                sceneTime: s.time + 0.15,
                wreck: { ...s.wreck!, time: s.wreck!.time + 0.15 },
              },
              0.15,
              s.time + 0.15,
            );
            reducedRest.push({ world: world.id, stable: actors() === rest });
          }
          if (live)
            await window.__attachFrame(
              `${world.id}-${gentle ? 'gentle-' : ''}${age}`,
              live,
            );
        }
      }
    }
    r.reset();
    return {
      rows,
      reducedRest,
      cleared:
        effects.pool.every((p) => !p.visible) &&
        effects.spectatorInk.getLocalBounds().width === 0,
    };
  });
  for (const row of proof.rows) {
    expect(row.actors, row.world).toBeGreaterThan(1);
    expect(row.originals, row.world).toBeGreaterThan(0);
    expect(row.pool).toBe(192);
    expect(row.replay).toBe(true);
    expect(row.freeze).toBe(true);
    expect(row.immutable).toBe(true);
    // Some anticipation frames consist entirely of sprites; an empty Graphics
    // has zero bounds. Check ink when it exists, and require ink for each world.
    if (row.bounds[1] > row.bounds[0]) {
      expect(row.bounds[0]).toBeGreaterThan(2600);
      expect(row.bounds[1]).toBeLessThan(3400);
      expect(row.bounds[2]).toBeGreaterThan(-280);
      expect(row.bounds[3]).toBeLessThan(40);
    }
  }
  expect(proof.reducedRest).toHaveLength(courses.length);
  for (const rest of proof.reducedRest)
    expect(rest.stable, rest.world).toBe(true);
  expect(proof.cleared).toBe(true);
  expect(errors).toEqual([]);
  expect(
    new Set(
      proof.rows
        .filter((row) => row.bounds[1] > row.bounds[0])
        .map((row) => row.world),
    ).size,
  ).toBe(courses.length);
});
