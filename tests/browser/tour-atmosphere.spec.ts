import { KITS } from '../../lib/game/catalogue/kits';
import type { WorldId } from '../../lib/game/content';
import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('each new weather layer has its own visible motion, a steady reduced pose and room for the painted course', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const worlds = Object.keys(KITS) as WorldId[];
  const report = await page.evaluate(async (ids) => {
    const c = window.__hoof;
    const r = c.renderer;
    await r.prepareLevel('radio', 'buttercup');
    r.reset();
    r.draw(
      {
        ...c.state,
        phase: 'flight',
        launched: true,
        world: 'radio',
        x: 2300,
        y: -140,
      },
      0,
      3,
    );
    const sky = r.atmosphere;
    const print = r.bgSprites[0];
    const plate = sky.view.shader?.resources.weather.uniforms.uPrint;
    const registered = [print.x, print.y, print.width, print.height].every(
      (n, i) => Math.abs(n - plate?.[i]) < 0.005,
    );
    const layer = r.background;
    const stage = r.scene;
    const behind =
      sky.view.parent === layer &&
      stage.getChildIndex(layer) < stage.getChildIndex(r.world);
    const native = r.app.renderer;
    const frame = r.app.screen.clone();
    frame.width = 320;
    frame.height = 216;
    const ground = 204;
    const masks = layer.children
      .filter((c) => c !== sky.view)
      .map((child) => ({ child, visible: child.visible }));
    for (const { child } of masks) child.visible = false;
    const read = (
      id: WorldId,
      t: number,
      reduced = false,
      density = 1,
      x = 0,
      camera = 1700 + 34 * t,
    ) => {
      sky.update(id, t, frame.width, ground, camera, reduced, density, {
        x,
        y: 0,
        width: frame.width,
        height: ground,
      });
      // Preserve the root scale and sample the real alpha over a clear surface.
      const { pixels } = native.extract.pixels({
        target: layer,
        frame,
        resolution: 1,
      });
      const a = new Uint8Array(pixels.length / 4);
      for (let i = 0; i < a.length; i++) a[i] = pixels[4 * i + 3] ?? 0;
      return a;
    };
    const same = (a: Uint8Array, b: Uint8Array) =>
      a.every((v, i) => v === b[i]);
    const rows = [];
    const poses: Uint8Array[] = [];
    try {
      for (const id of ids) {
        const a = read(id, 4);
        const later = read(id, 6.25);
        const reduced = read(id, 4, true);
        const held = read(id, 74, true);
        // Move only the print. Marks on its landmarks follow it pixel for
        // pixel, even though the airborne flock and the clock are frozen.
        const pan = 27;
        const shifted = read(id, 4, true, 1, pan);
        const follows = held.filter(
          (v, i) =>
            i % frame.width < frame.width - pan &&
            Math.abs(v - (shifted[i] ?? 0)) > 12 &&
            Math.abs(v - (shifted[i + pan] ?? 0)) < 3 &&
            v > 12,
        ).length;
        // With both motion and detail reduced, keep visible figures between
        // the top panel and the ground. Broad shafts alone are too dim.
        const quiet = read(id, 4, true, 0.55);
        const band = quiet.subarray(frame.width * 40, frame.width * 152);
        const soft = read(id, 4, false, 0.55);
        const off = read(id, 4, false, 0.35);
        const sum = (x: Uint8Array) => x.reduce((total, v) => total + v, 0);
        const first = sum(a);
        rows.push({
          id,
          follows,
          distinct: poses.every((other) => !same(a, other)),
          solid: a.filter((v) => v > 20).length,
          changed: a.filter((v, i) => Math.abs(v - (later[i] ?? 0)) > 4).length,
          average: first / a.length,
          softer: sum(soft) > 0 && sum(soft) < first,
          disabled: sum(off) === 0,
          still: sum(reduced) > 0 && same(reduced, held),
          readable: band.some((v) => v > 70),
          wrapped: same(a, read(id, 68, false, 1, 0, 1700 + 34 * 4)),
          seek: same(a, read(id, 4)),
          spill: a.subarray(ground * frame.width).some((v) => v !== 0),
        });
        poses.push(a);
      }
      return { registered, behind, rows };
    } finally {
      for (const { child, visible } of masks) child.visible = visible;
    }
  }, worlds);
  expect(report.behind).toBe(true);
  expect(report.registered).toBe(true);
  expect(report.rows).toHaveLength(worlds.length);
  for (const row of report.rows) {
    if (['reef', 'feast', 'jurassic', 'opera', 'gut', 'clock'].includes(row.id))
      expect(row.follows, row.id).toBe(0);
    else expect(row.follows, row.id).toBeGreaterThan(15);
    expect(row.distinct, row.id).toBe(true);
    expect(row.solid, row.id).toBeGreaterThan(180);
    expect(row.changed, row.id).toBeGreaterThan(180);
    expect(row.average, row.id).toBeLessThan(24);
    expect(row.softer, row.id).toBe(true);
    expect(row.disabled, row.id).toBe(true);
    expect(row.still, row.id).toBe(true);
    expect(row.readable, row.id).toBe(true);
    expect(row.wrapped, row.id).toBe(true);
    expect(row.seek, row.id).toBe(true);
    expect(row.spill, row.id).toBe(false);
  }
  expect(errors).toEqual([]);
});
