import { KITS, type KitWorld } from '../../lib/game/catalogue/kits';
import { expect, openArena, test } from './fixtures';

test('new stages share one rail sheet and upload only the booked cast before play', async ({
  page,
}) => {
  const worlds = Object.keys(KITS) as KitWorld[];
  const rails = '/arcade/tour-rails.webp';
  const local = (id: KitWorld) => [
    `/arcade/kit-${id}.webp`,
    `/arcade/stomp-${id}.webp`,
  ];
  const watched = new Set([rails, ...worlds.flatMap(local)]);
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (watched.has(path)) requests.push(path);
  });
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    await c.renderer.prepareLevel('farm', 'buttercup');
  });
  expect(requests).toEqual([]);

  const expected = [rails];
  for (const [index, world] of worlds.entries()) {
    const report = await page.evaluate(
      async ({ world, kit }) => {
        const r = window.__hoof.renderer;
        // A retry while the first request is still loading must not leave
        // a second rig or a Sprite holding the fallback texture.
        await Promise.all([
          r.prepareLevel(world, 'buttercup'),
          r.loadWorld(world),
        ]);
        const lookup = (part: string) => {
          const texture = r.textures[part];
          if (!texture) throw new Error(world + ' missing ' + part);
          return texture;
        };
        const rig = r.sideshow.getChildByLabel(world);
        const bound = [kit.stage, kit.bonus].map((part) => {
          const actor = rig?.getChildByLabel(part, true);
          return actor && 'texture' in actor && actor.texture === lookup(part);
        });
        const cells = Object.values(kit).map(lookup);
        const rail = lookup(world + 'Rail');
        const sources = [
          ...cells,
          rail,
          lookup('stomp-' + world),
          r.backgrounds.get(world),
          r.terrainTextures.get(world),
        ];
        const gpu = r.app.renderer;
        const resident = sources.every(
          (texture) => !!texture?.source._gpuData[gpu.uid],
        );
        const queue = gpu.prepare.getQueue().length;
        await r.loadWorld(world);
        return {
          bound,
          resident,
          queue,
          rigs: r.sideshow.children.filter((view) => view.label === world)
            .length,
          reused:
            r.sideshow.getChildByLabel(world) === rig &&
            cells[0] === r.textures[kit.boss],
          sheets: new Set(cells.map((texture) => texture.source)).size,
          cells: cells.map(({ frame: f }) => [f.x, f.y, f.width, f.height]),
          rail: [rail.frame.y, rail.width, rail.height],
        };
      },
      { world, kit: KITS[world] },
    );
    expected.push(...local(world));
    expect(requests.toSorted(), world).toEqual(expected.toSorted());
    expect(report, world).toEqual({
      bound: [true, true],
      resident: true,
      queue: 0,
      rigs: 1,
      reused: true,
      sheets: 1,
      cells: Array.from({ length: 6 }, (_, i) => [
        (i % 3) * 224,
        Math.floor(i / 3) * 224,
        224,
        224,
      ]),
      rail: [index * 64, 1024, 64],
    });
  }
  expect(errors).toEqual([]);
});
