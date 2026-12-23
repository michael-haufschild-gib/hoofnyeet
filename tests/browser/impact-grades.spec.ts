import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import { mediaPayload, writeProof } from './proof';

test('contact angle changes the crumple, road rash and burst through the glass', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const results = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const crashPath = '/lib/game/crash.ts',
      samples = '/tests/support/landing.ts';
    const { initPhysics, CrashWorld }: typeof import('../../lib/game/crash') =
      await import(crashPath);
    const { drop }: typeof import('../support/landing') = await import(samples);
    await initPhysics();
    const { state: s, wreck: fixture } = drop({
      version: 10,
      speed: 824,
      quality: 0.81,
      catches: 0,
    });
    fixture.dispose();
    await r.prepareLevel(
      s.world,
      'buttercup',
      undefined,
      s.ability,
      undefined,
      s.bill,
      s.equipment,
    );
    const small = document.createElement('canvas');
    small.width = Math.min(700, r.w);
    small.height = Math.round((small.width * r.h) / r.w);
    const ctx = small.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Missing contact sample');
    function blood() {
      if (!ctx) throw Error('Missing pixels');
      ctx.drawImage(r.canvas, 0, 0, small.width, small.height);
      const data = ctx.getImageData(0, 0, small.width, small.height).data;
      let red = 0,
        edge = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (
          (data[i] ?? 0) < 121 ||
          (data[i + 1] ?? 0) > 58 ||
          (data[i + 2] ?? 0) > 80
        )
          continue;
        red++;
        const x = ((i / 4) % small.width) / small.width;
        if (x < 0.18 || x > 0.82) edge++;
      }
      const area = data.length / 4;
      return {
        red: red / area,
        edge: edge / area,
        pixels: new Uint32Array(data.buffer),
      };
    }
    // WebP can hide a small shift in the ink between identical poses.
    function samePixels(a: Uint32Array, b: Uint32Array) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    }
    async function smash(vy: number) {
      s.impactSpeed = 1150;
      s.vx = Math.sqrt(s.impactSpeed ** 2 - vy ** 2);
      s.vy = vy;
      const arena = new CrashWorld(s);
      const images = [];
      r.reduced = r.gentle = false;
      r.reset();
      try {
        for (const tick of [1, 9, 16, 29, 54, 106]) {
          while (arena.elapsed * 120 < tick - 0.5) {
            arena.step(1 / 120);
            for (const event of arena.drain()) r.event(event);
          }
          const frame = arena.snapshot();
          s.wreck = frame;
          s.time = s.phaseTime = s.sceneTime = frame.time;
          const captured = JSON.stringify(frame);
          r.draw(s, 0, s.time);
          const { pixels, ...sample } = blood();
          const picture = small.toDataURL('image/webp', 0.93);
          const torso = r.bodySprites.get(arena.torso.handle);
          if (!torso) throw Error('Missing physical torso');
          const cloth = torso.getChildByLabel('bruised-hide');
          const grade = frame.carnage?.cues.find((c) => c.contact)?.contact
            ?.grade;
          r.draw(s, 0, s.time);
          const repeat = blood();
          const stable =
            samePixels(pixels, repeat.pixels) &&
            picture === small.toDataURL('image/webp', 0.93);
          r.gentle = true;
          r.draw(s, 0, s.time);
          const { red, edge } = blood();
          r.gentle = false;
          images.push({
            tick,
            grade,
            picture,
            ...sample,
            sweet: { red, edge },
            stable,
            unchanged: captured === JSON.stringify(frame),
            bent: cloth?.visible ?? false,
          });
        }
      } finally {
        arena.dispose();
      }
      return images;
    }
    const readings = [];
    for (const vy of [118, 584, 1100]) readings.push(await smash(vy));
    return readings;
  });
  const report = results.map((row) =>
    row.map(({ picture: _picture, ...rest }) => rest),
  );
  await writeProof(
    info.outputPath('impacts.json'),
    Buffer.from(JSON.stringify(report)),
  );
  for (const frames of results)
    for (const f of frames) {
      const suffix = f.picture.startsWith('data:image/png') ? 'png' : 'webp';
      await writeProof(
        info.outputPath('grade-' + f.grade + '-' + f.tick + '.' + suffix),
        mediaPayload(f.picture),
      );
    }
  const [skid, slam, guts] = report.map((row) =>
    row.find((f) => f.tick === 16),
  );
  if (!skid || !slam || !guts) throw Error('Missing hits');
  expect([skid.grade, slam.grade, guts.grade]).toEqual([1, 2, 3]);
  expect([skid.bent, slam.bent, guts.bent]).toEqual([true, true, true]);
  expect(guts.edge - guts.sweet.edge).toBeGreaterThan(0.003);
  expect(guts.red - guts.sweet.red).toBeGreaterThan(
    slam.red - slam.sweet.red + 0.007,
  );
  expect(slam.red - slam.sweet.red).toBeGreaterThan(
    skid.red - skid.sweet.red + 0.0015,
  );
  expect(report.flat().filter((f) => !f.unchanged || !f.stable)).toEqual([]);
  expect(errors).toEqual([]);
});
