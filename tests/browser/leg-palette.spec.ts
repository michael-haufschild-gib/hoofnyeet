import { expect, test } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('both leg silhouettes match isolated coat prints at native resolution, even after graphics restore', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const rows = await page.evaluate(async () => {
    const path = '/lib/game/effects/shaders/pony-palette.ts';
    const {
      ponyPalette,
    }: typeof import('../../lib/game/effects/shaders/pony-palette') =
      await import(path);
    const r = window.__hoof.renderer;
    const renderer = r.app.renderer;
    const head = r.ponyParts.head;
    if (!head) throw Error('No pony rig');
    const Sprite = head.constructor as typeof import('pixi.js').Sprite;
    const Container = r.pony.constructor as typeof import('pixi.js').Container;
    const legs = ['straightLeg', 'bentLeg'] as const;
    const rows = [];
    for (const [pony, restore] of [
      ['bubblegum', false],
      ['pistachio', false],
      ['midnight', false],
      ['midnight', true],
    ] as const) {
      if (restore) r.restoreGraphics();
      await r.prepareLevel('farm', pony);
      for (const leg of legs) {
        const base = r.ponyTexture(leg, 'buttercup');
        const primed = r.paletteTextures.get(pony + ':' + leg);
        const print = r.ponyTexture(leg, pony);
        const stored = renderer.extract.pixels(print);
        // A single isolated sprite is the reference for both the palette
        // and its edges. Keep the native texel grid, independent of rig size.
        const target = new Container();
        const sprite = target.addChild(new Sprite(base));
        const frame = base.frame.clone();
        frame.x = frame.y = 0;
        sprite.setSize(frame.width, frame.height);
        const filter = ponyPalette(pony);
        target.filters = [filter];
        const isolated = renderer.extract.pixels({
          target,
          frame,
          resolution: 1,
        });
        target.destroy({ children: true });
        filter.destroy();
        const ink = stored.pixels;
        const changed = ink.reduce(
          (n, value, i) => n + Number(value !== isolated.pixels[i]),
          0,
        );
        rows.push({
          pony,
          leg,
          ready: primed === print,
          colour: print.source !== base.source,
          source: print.source.uid,
          width: stored.width,
          height: stored.height,
          native: [frame.width, frame.height],
          painted: ink.reduce(
            (n, v, i) => n + Number(i % 4 === 3 && v > 220),
            0,
          ),
          changed,
        });
      }
      const straight = r.ponyTexture('straightLeg', pony);
      const bent = r.ponyTexture('bentLeg', pony);
      if (straight.source !== bent.source)
        throw Error('Two separate leg prints');
      const Texture = straight.constructor as typeof import('pixi.js').Texture;
      const frame = straight.frame.clone();
      frame.y = straight.frame.bottom;
      frame.height = bent.frame.top - frame.y;
      frame.width = straight.source.width;
      const gutter = new Texture({ source: straight.source, frame });
      const seam = renderer.extract.pixels(gutter);
      gutter.destroy(false);
      if (frame.height < 2 || seam.pixels.some(Boolean))
        throw Error('Missing clear texels between ' + pony + ' leg prints');
    }
    return rows;
  });
  await info.attach('leg-palette', {
    body: JSON.stringify(rows),
    contentType: 'application/json',
  });
  for (const row of rows) {
    const detail = JSON.stringify(row);
    expect.soft(row.ready, detail).toBe(true);
    expect.soft(row.colour, detail).toBe(true);
    expect.soft(row.painted, detail).toBeGreaterThan(5000);
    expect.soft([row.width, row.height], detail).toEqual(row.native);
    expect.soft(row.changed, detail).toBe(0);
  }
  expect(new Set(rows.map((row) => row.source)).size).toBe(4);
  expect(errors).toEqual([]);
});
