import { expect, openArena, test } from './fixtures';

test.use({ preload: false });

test('the page, live game and export share one image request per common illustration', async ({
  page,
}) => {
  const paths = [
    'crew',
    'kit-dental',
    'kit-heckle',
    'kit-jury',
    'kit-rally',
    'kit-revenge',
    'gear/spring',
  ].map((name) => '/arcade/' + name + '.webp');
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (paths.includes(path)) requests.push(path);
  });
  const errors = await openArena(page);
  const result = await page.evaluate(async (files) => {
    const path = '/lib/game/renderer/asset-loading.ts';
    const {
      ArenaArtwork,
    }: typeof import('../../lib/game/renderer/asset-loading') = await import(
      path
    );
    const live = new ArenaArtwork();
    const film = new ArenaArtwork();
    const pictures = await Promise.all(
      files.map(async (file) => {
        const icon = new Image();
        icon.src = file;
        const [a, b] = await Promise.all([
          live.load(file),
          film.load(file),
          icon.decode(),
        ]);
        if (a !== b) throw new Error('Duplicate texture ' + file);
        const pixels: HTMLImageElement | ImageBitmap = a.source.resource;
        return { icon, pixels };
      }),
    );
    live.dispose();
    const available = pictures.every(
      ({ pixels }) =>
        pixels instanceof HTMLImageElement &&
        pixels.crossOrigin === null &&
        pixels.naturalWidth > 0,
    );
    film.dispose();
    return {
      available,
      detached: pictures.every(
        ({ pixels }) =>
          pixels instanceof HTMLImageElement && !pixels.hasAttribute('src'),
      ),
      intact: pictures.every(({ icon }) => icon.naturalWidth > 0),
    };
  }, paths);
  expect(requests.sort()).toEqual(paths.sort());
  expect(result).toEqual({ available: true, detached: true, intact: true });
  expect(errors).toEqual([]);
});
