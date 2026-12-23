import { WORLDS as TOUR, type WorldId } from '../../lib/game/content';
import {
  KITS,
  TRACKSIDE_FANS,
  type KitWorld,
} from '../../lib/game/catalogue/kits';
import { hasToes } from '../../lib/game/effects/viscera/foot-mesh';
import { isFestive } from '../../lib/game/festive/season';
import { expect, openArena, test } from './fixtures';

/** In December every shoe without toes is the same red boot, which stays. */
function ownShoe(id: WorldId) {
  return !isFestive() || hasToes(id);
}

test('each new stage uploads its own rail and only its booked cast before play', async ({
  page,
}) => {
  const worlds = Object.keys(KITS) as KitWorld[];
  const local = (id: KitWorld) => [
    `/arcade/kit-${id}.webp`,
    `/arcade/rail-${id}.webp`,
    `/arcade/offcut-${id}.webp`,
    ...(ownShoe(id) ? [`/arcade/stomp-${id}.webp`] : []),
  ];
  const watched = new Set(worlds.flatMap(local));
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname.replace(/avif$/, 'webp');
    if (watched.has(path)) requests.push(path);
  });
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    await c.renderer.prepareLevel('farm', 'buttercup');
  });
  expect(requests).toEqual([]);

  const expected: string[] = [];
  for (const world of worlds) {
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
          lookup('offcut-' + world),
          lookup('joint-' + world),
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
      rail: [0, 1024, 64],
    });
  }
  expect(errors).toEqual([]);
});

test('long tours close native venue images and return every actor pixel without reloading local files', async ({
  page,
}) => {
  const urls: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname.replace(/avif$/, 'webp');
    if (path.endsWith('.webp')) urls.push(path);
  });
  const errors = await openArena(page);
  const feet = ['candy', 'reef'] as const;
  const shoes = feet.filter(ownShoe).map((id) => 'stomp-' + id);
  const report = await page.evaluate(async (local) => {
    const c = window.__hoof;
    c.setExporting(true);
    const r = c.renderer;
    const native = r.app.renderer;
    if (!('gl' in native)) throw new Error('Expected WebGL');
    const contentPath = '/lib/game/content.ts';
    const simPath = '/lib/game/simulation.ts';
    const { WORLDS }: typeof import('../../lib/game/content') = await import(
      contentPath
    );
    const { createGame }: typeof import('../../lib/game/simulation') =
      await import(simPath);
    const state = Object.assign(createGame(), {
      phase: 'flight' as const,
      launched: true,
      x: 2300,
      y: -180,
      time: 3,
      sceneTime: 3,
    });
    const stop = async (id: WorldId) => {
      r.reset();
      await r.prepareLevel(id, 'pistachio');
      state.world = id;
      r.draw(state, 0, 3);
    };
    function picture(key: string) {
      const image = r.textures[key];
      if (!image) throw new Error('Missing actor ' + key);
      return image;
    }
    await stop('candy');
    await stop('reef');
    const keys = [
      'candyRail',
      'reefRail',
      ...local,
      'offcut-candy',
      'joint-candy',
      'organ-cart',
      'offcut-reef',
      'joint-reef',
      'lobster',
      'siren',
    ];
    const first = keys.map((key) => {
      const texture = picture(key);
      const pixels: ImageBitmap | HTMLImageElement = texture.source.resource;
      const handle = native.texture.getGlSource(texture.source).texture;
      return {
        key,
        texture,
        original: native.extract.pixels(texture),
        pixels,
        handle,
      };
    });
    const fan = picture('sealFan').source;
    for (const { id } of WORLDS)
      if (id !== 'candy' && id !== 'reef') await stop(id);
    const released = first.every(
      ({ texture, pixels, handle }) =>
        !native.gl.isTexture(handle) &&
        !texture.source._gpuData[native.uid] &&
        !texture.source.resource &&
        ('close' in pixels ? !pixels.width : !pixels.hasAttribute('src')),
    );
    const shared = fan === picture('sealFan').source && !!fan.resource;
    const boots = WORLDS.map(({ id }) => picture('stomp-' + id).source);
    const rails = WORLDS.map(({ id }) => picture(id + 'Rail').source);
    const offcuts = WORLDS.map(({ id }) => picture('offcut-' + id).source);
    const counts = [boots, rails, offcuts].map((textures) => ({
      decoded: textures.filter((s) => s.resource).length,
      uploaded: textures.filter((s) => s._gpuData[native.uid]).length,
      sources: new Set(textures).size,
    }));
    // Direct seeks can arrive before prepareLevel has decoded the sleeping cast.
    state.world = 'reef';
    r.draw(state, 0, 3);
    await stop('reef');
    await stop('candy');
    const exact = first.map(({ key, texture, original }) => {
      const active = picture(key);
      if (active !== texture || !active.source._gpuData[native.uid])
        return false;
      const copy = native.extract.pixels(active);
      return (
        copy.width === original.width &&
        copy.height === original.height &&
        original.pixels.every((value, i) => copy.pixels[i] === value)
      );
    });
    return {
      released,
      shared,
      counts,
      exact,
      queue: native.prepare.getQueue().length,
      error: native.gl.getError(),
    };
  }, shoes);
  expect(report.released).toBe(true);
  expect(report.shared).toBe(true);
  const boots = TOUR.filter(({ id }) => ownShoe(id)).length;
  expect(report.counts.map(({ sources }) => sources)).toEqual([
    boots + Number(boots < TOUR.length),
    TOUR.length,
    TOUR.length,
  ]);
  for (const { decoded, uploaded } of report.counts.slice(1)) {
    expect(decoded).toBeLessThanOrEqual(4);
    expect(uploaded).toBeLessThanOrEqual(3);
  }
  expect(report.exact).toEqual(
    Array.from({ length: 9 + shoes.length }, () => true),
  );
  expect(report.queue).toBe(0);
  expect(report.error).toBe(0);
  for (const path of [
    ...TRACKSIDE_FANS.map((name) => `/arcade/fan-${name}.webp`),
    '/arcade/rail-candy.webp',
    '/arcade/rail-reef.webp',
    ...(ownShoe('reef') ? ['/arcade/stomp-reef.webp'] : []),
    '/arcade/offcut-reef.webp',
    '/arcade/kit-reef.webp',
    '/art/carnage/organ-cart.webp',
  ])
    expect(
      urls.filter((url) => url === path),
      path,
    ).toHaveLength(1);
  expect(errors).toEqual([]);
});
