import { expect, test } from './fixtures';
import { writeProof } from './proof';
import { openFrozenScene } from './scene-fixture';

test('the missed film jumps its sprockets behind one readable airborne pony', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const sim = '/lib/game/simulation.ts';
    const crew = '/lib/game/catalogue/crew.ts';
    const { createGame }: typeof import('../../lib/game/simulation') =
      await import(sim);
    const {
      boardingOrder,
      passGate,
    }: typeof import('../../lib/game/catalogue/crew') = await import(crew);
    const r = window.__hoof.renderer;
    const seed = 1712724861;
    const equipment = ['wings', 'feather', 'beans', 'spring'];
    const bill = {
      opening: 'cinema',
      apex: 'cannon',
      finale: 'opera',
    } as const;
    await r.prepareLevel(
      'moon',
      'buttercup',
      undefined,
      'spring',
      undefined,
      bill,
      equipment,
    );
    const s = createGame();
    Object.assign(s, {
      seed,
      bill,
      equipment,
      contentVersion: 10,
      world: 'moon',
      reactive: true,
      launched: true,
      phase: 'flight',
      y: -320,
      vx: 1000,
      vy: -454,
      rotation: -0.18,
      crew: passGate(boardingOrder('moon', seed), 176 / 120, false, 0),
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Missing cinema readback');
    const film = r.scene.filters?.find((f) => f.resources.nitrate);
    if (!film) throw Error('Missing cinema filter');
    const controls = film.resources.nitrate.uniforms;
    const read = (visible: boolean) => {
      r.pony.renderable = visible;
      r.app.render();
      ctx.drawImage(r.canvas, 0, 0, r.w, r.h);
      const data = ctx.getImageData(0, 0, r.w, r.h).data;
      return new DataView(data.buffer, data.byteOffset, data.byteLength);
    };
    function delta(a: DataView, b: DataView, i: number) {
      return (
        Math.abs(a.getUint8(i) - b.getUint8(i)) +
        Math.abs(a.getUint8(i + 1) - b.getUint8(i + 1)) +
        Math.abs(a.getUint8(i + 2) - b.getUint8(i + 2))
      );
    }
    const rows = [];
    for (const [w, h, hud] of [
      [667, 310, 80],
      [375, 570, 131],
      [320, 471, 125],
    ] as const) {
      if (w === 320) {
        for (let i = 0; i < 120; i++) r.budget.sample(1 / 30, true);
      }
      r.resize(w, h, 0);
      r.hudInset = hud;
      canvas.width = w;
      canvas.height = h;
      for (const t of [1.65, 1.82, 1.958, 2.18, 2.325]) {
        s.phaseTime = t;
        s.x = 910 + 910 * t;
        s.time = t + 4;
        r.reset();
        r.draw(s, 0, s.time);
        const exposure = controls.uStock[2];
        const slip = controls.uPicture[3];
        if (!film.enabled || !(slip > 0)) throw Error('The reel never slipped');
        // Keep the camera and animation identical. Hiding only the rig
        // lets the pixels identify its real silhouette and any ghost.
        const projected = read(true);
        const negative = read(false);
        // Compare motion to the first barely slipped frame so a static
        // hand tint alone cannot pass for a jumping reel.
        controls.uPicture[3] = 0.015;
        const steady = read(false);
        controls.uPicture[3] = slip;
        controls.uStock[2] = 0;
        const empty = read(false);
        const original = read(true);
        controls.uStock[2] = exposure;
        let ink = 0,
          held = 0,
          ghost = 0,
          printed = 0,
          jumped = 0;
        for (let i = 0; i < original.byteLength; i += 4) {
          const live = delta(original, empty, i);
          const seen = delta(projected, negative, i);
          if (live > 100) {
            ink++;
            if (seen > live * 0.7) held++;
          }
          if (live < 8 && seen > 100) ghost++;
          if (delta(negative, empty, i) > 70) printed++;
          if (delta(negative, steady, i) > 70) jumped++;
        }
        rows.push({
          w,
          t,
          density: controls.uDetail,
          ink,
          retained: held / ink,
          ghost: ghost / ink,
          film: printed / (w * h),
          movement: jumped / (w * h),
        });
      }
    }
    return rows;
  });
  const path = info.outputPath('motion.json');
  await writeProof(path, Buffer.from(JSON.stringify(result)));
  await info.attach('film-motion', { path, contentType: 'application/json' });
  for (const row of result) {
    const detail = JSON.stringify(row);
    if (row.w === 320) expect(row.density, detail).toBeLessThan(0.56);
    expect.soft(row.ink, detail).toBeGreaterThan(1000);
    expect.soft(row.retained, detail).toBeGreaterThan(0.95);
    expect.soft(row.ghost, detail).toBeLessThan(0.035);
    expect.soft(row.film, detail).toBeGreaterThan(0.16);
    expect.soft(row.movement, detail).toBeGreaterThan(0.04);
  }
  expect(errors).toEqual([]);
});
