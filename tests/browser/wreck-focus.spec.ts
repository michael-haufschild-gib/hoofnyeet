import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import { mediaPayload, writeProof } from './proof';

test('the same expressive head, boost and both hands punch through the exploding wallpaper', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const crashPath = '/lib/game/crash.ts',
      samplePath = '/tests/support/landing.ts';
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      crashPath
    );
    const { drop }: typeof import('../support/landing') = await import(
      samplePath
    );
    await initPhysics();
    const { wreck, state: s } = drop({
      version: 10,
      speed: 288,
      quality: 0.92,
      catches: 0,
    });
    const tile = document.createElement('canvas');
    tile.width = tile.height = 40;
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('No crop');
    const shot = (x: number, y: number, radius: number) => {
      const sx = r.canvas.width / r.w,
        sy = r.canvas.height / r.h;
      ctx.clearRect(0, 0, 40, 40);
      ctx.drawImage(
        r.canvas,
        (x - radius) * sx,
        (y - radius) * sy,
        radius * 2 * sx,
        radius * 2 * sy,
        0,
        0,
        40,
        40,
      );
      return ctx.getImageData(0, 0, 40, 40).data;
    };
    let contour;
    const frames = [];
    const outfit = { ponyId: 'buttercup', hat: 'crown' } as const;
    s.outfit = outfit;
    const draw = () => r.draw(s, 0, s.time);
    const sheet = document.createElement('canvas');
    sheet.width = Math.min(854, r.w);
    sheet.height = Math.round((sheet.width * r.h) / r.w);
    const photo = () => {
      sheet
        .getContext('2d')
        ?.drawImage(r.canvas, 0, 0, sheet.width, sheet.height);
      return sheet.toDataURL('image/webp', 0.93);
    };
    try {
      await r.prepareHat(outfit.hat);
      await r.prepareLevel(
        s.world,
        outfit.ponyId,
        undefined,
        s.ability,
        undefined,
        s.bill,
        s.equipment,
      );
      let tick = 0;
      for (const at of [
        6.25, 6.45, 6.57, 6.64, 6.76, 6.84, 6.97, 7.04, 7.15, 7.34, 7.93, 10.4,
        15.21,
      ]) {
        while (tick / 120 < at) {
          if (tick === 733 || tick === 777 || tick === 809)
            wreck.action('primary');
          if (tick === 785 || tick === 803) wreck.action('secondary');
          tick++;
          wreck.step(1 / 120);
        }
        wreck.drain();
        const frame = wreck.snapshot();
        s.wreck = frame;
        s.time = s.phaseTime = s.sceneTime = frame.time;
        const captured = JSON.stringify(frame);
        r.reset();
        draw();
        const id = frame.headId;
        const head = id === undefined ? undefined : r.bodySprites.get(id);
        if (!head) throw Error('Missing live head');
        const cut = head.getChildByLabel('buttercup-ink');
        contour ??= cut;
        const art = head.children.filter((c) => c.visible);
        const box = head.getBounds();
        const x = (box.minX + box.maxX) * 0.5,
          y = (box.minY + box.maxY) * 0.5;
        const size = Math.max(head.width, head.height) * r.zoom;
        const before = shot(x, y, size * 0.45);
        const picture = photo();
        head.visible = false;
        r.app.render();
        const after = shot(x, y, size * 0.45);
        head.visible = true;
        let n = 0;
        for (let k = 0; k < before.length; k += 4) {
          const color = (i: number) =>
            Math.abs((before[i] ?? 0) - (after[i] ?? 0));
          if (color(k) + color(k + 1) + color(k + 2) > 66) n++;
        }
        draw();
        frames.push({
          at,
          picture,
          area: n / 1600,
          ink: !!cut && cut === contour && art.length === 1 && art[0] === cut,
          size,
          open: r.impactEffects.breach.open,
          action: r.riot?.apron.visible,
          jet: r.jet?.view.visible,
          frozen: shot(x, y, size * 0.45).every(
            (value, i) => value === before[i],
          ),
          immutable: captured === JSON.stringify(frame),
        });
      }
      r.reduced = true;
      draw();
      const still = photo();
      draw();
      return {
        frames,
        still: still === photo(),
        quiet: !r.impactEffects.breach.filter.enabled,
      };
    } finally {
      wreck.dispose();
    }
  });
  const summary = result.frames.map(
    ({ picture: _picture, ...reading }) => reading,
  );
  await writeProof(
    info.outputPath('faces.json'),
    Buffer.from(JSON.stringify(summary)),
  );
  for (const f of result.frames) {
    await writeProof(
      info.outputPath(
        'head-' +
          f.at +
          (f.picture.startsWith('data:image/png') ? '.png' : '.webp'),
      ),
      mediaPayload(f.picture),
    );
  }
  const inside = result.frames.filter((f) => f.open);
  expect(inside.length).toBeGreaterThan(5);
  expect(
    inside.every((f) => f.area > 0.27),
    JSON.stringify(summary),
  ).toBe(true);
  expect(inside.every((f) => f.size >= 44)).toBe(true);
  expect(
    result.frames.every((f) => f.ink),
    'one cutout follows the moving cheeks',
  ).toBe(true);
  expect(inside.some((f) => f.jet && f.action)).toBe(true);
  expect(result.frames.every((f) => f.immutable && f.frozen)).toBe(true);
  expect(result.still && result.quiet).toBe(true);
  expect(errors).toEqual([]);
});
