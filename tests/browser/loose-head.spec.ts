import { test, expect, openArena } from './fixtures';
import { quickCountdown } from './inputs';
import { mediaPayload, writeProof } from './proof';

test('the real severed face stays in shot throughout a rolling crash', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  const proof = await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    if (!c.physics) throw Error('Countdown did not load the physics engine');
    const landing = '/tests/support/landing.ts';
    const { drop }: typeof import('../support/landing') = await import(landing);
    const { state: s, wreck: w } = drop({
      version: 10,
      quality: 1,
      speed: 810,
    });
    const r = c.renderer;
    try {
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        'spring',
        undefined,
        s.bill,
      );
      r.reset();
      let seen = 0;
      let samples = 0;
      let gap = 0;
      let longest = 0;
      let sideRoom = Infinity;
      let readable = 0;
      let last = 0;
      let underBoot = 0;
      let reduced = 0;
      const photos = [];
      const visible = [];
      const tile = document.createElement('canvas');
      tile.width = tile.height = 24;
      const context = tile.getContext('2d', { willReadFrequently: true });
      if (!context) throw Error('Cannot inspect the face');
      const sample = (x: number, y: number) => {
        const width = r.canvas.width / r.w;
        const height = r.canvas.height / r.h;
        const radius = r.zoom * 32;
        context.clearRect(0, 0, 24, 24);
        context.drawImage(
          r.canvas,
          (x - radius) * width,
          (y - radius) * height,
          radius * 2 * width,
          radius * 2 * height,
          0,
          0,
          24,
          24,
        );
        return context.getImageData(0, 0, 24, 24).data;
      };
      for (let i = 0; i < 24 * 120; i++) {
        if (i % 23 === 1) w.action(i % 46 === 1 ? 'primary' : 'secondary');
        w.step(1 / 120);
        for (const event of w.drain()) r.event(event);
        if (i % 20) continue;
        const frame = w.snapshot();
        if (frame.settled) break;
        s.wreck = frame;
        s.time = s.phaseTime = s.sceneTime = w.elapsed;
        r.draw(s, 1 / 6, s.time);
        if (frame.show?.stomp?.strike) {
          const intact = () =>
            frame.bodies.some(
              (part) =>
                (part.id === frame.headId ||
                  part.part === 'offended-head' ||
                  part.part === 'surprisedHead' ||
                  part.part === 'head') &&
                r.bodySprites.get(part.id)?.visible,
            ) || r.crashHeadwear.view.visible;
          if (intact()) throw Error('The boot left a whole head or a hat');
          underBoot++;
          if (underBoot === 1 || underBoot === 4)
            photos.push({
              at: w.elapsed.toFixed(2),
              url: r.canvas.toDataURL('image/webp', 0.88),
            });
          r.reduced = true;
          r.draw(s, 0, s.time);
          if (!intact()) reduced++;
          r.reduced = false;
          r.draw(s, 0, s.time);
          continue;
        }
        if (!frame.carnage?.attachments.length) continue;
        const body = frame.bodies.find((b) => b.id === frame.headId);
        const head = body && r.bodySprites.get(body.id);
        if (!head?.visible || !body || body.part !== 'offended-head')
          throw Error('Severed head lost its sprite');
        const box = head.getBounds();
        // A visible centre can still leave the nose outside a narrow phone.
        sideRoom = Math.min(sideRoom, box.minX, r.w - box.maxX);
        const x = (box.minX + box.maxX) / 2;
        const y = (box.minY + box.maxY) / 2;
        const onScreen =
          x > 0 && x < r.w && y > r.hudInset && y < r.h - r.captionInset;
        if (onScreen) seen++;
        gap = onScreen ? 0 : gap + 1;
        longest = Math.max(longest, gap);
        if (
          onScreen &&
          Math.hypot(body.x - frame.focusX, body.y - frame.focusY) > 70
        )
          readable++;
        samples++;
        if (w.elapsed > last + 3) {
          last = w.elapsed;
          photos.push({
            at: w.elapsed.toFixed(2),
            url: r.canvas.toDataURL('image/webp', 0.88),
          });
        }
        // A truck can legitimately pass in front. Measure what the face
        // contributes to the visible image, including in the final pile.
        if (i % 60) continue;
        const withFace = sample(x, y);
        head.visible = false;
        r.app.render();
        const withoutFace = sample(x, y);
        head.visible = true;
        let changed = 0;
        for (let j = 0; j < withFace.length; j += 4) {
          const delta =
            Math.abs((withFace[j] ?? 0) - (withoutFace[j] ?? 0)) +
            Math.abs((withFace[j + 1] ?? 0) - (withoutFace[j + 1] ?? 0)) +
            Math.abs((withFace[j + 2] ?? 0) - (withoutFace[j + 2] ?? 0));
          if (delta > 50) changed++;
        }
        visible.push(changed / (24 * 24));
      }
      return {
        seen,
        readable,
        samples,
        longest,
        sideRoom,
        underBoot,
        reduced,
        photos,
        visible,
        bounces: w.snapshot().show?.bounces,
      };
    } finally {
      w.dispose();
    }
  });
  for (const photo of proof.photos) {
    const contentType = photo.url.slice(5, photo.url.indexOf(';'));
    const path = info.outputPath(`head-${photo.at}.${contentType.slice(6)}`);
    await writeProof(path, mediaPayload(photo.url));
    await info.attach(`landing-${photo.at}`, {
      path,
      contentType,
    });
  }
  const coverage = info.outputPath('coverage.json');
  await writeProof(
    coverage,
    Buffer.from(JSON.stringify({ ...proof, photos: undefined })),
  );
  await info.attach('head-coverage', {
    path: coverage,
    contentType: 'application/json',
  });
  expect(proof.bounces).toBe(10);
  expect(proof.samples).toBeGreaterThan(50);
  expect(proof.seen / proof.samples).toBeGreaterThan(0.94);
  expect(proof.readable / proof.samples).toBeGreaterThan(0.8);
  expect(proof.longest).toBeLessThan(4);
  expect(proof.sideRoom).toBeGreaterThanOrEqual(0);
  expect(proof.underBoot).toBeGreaterThan(2);
  expect(proof.reduced).toBe(proof.underBoot);
  expect(proof.visible.slice(-2).some((v) => v > 0.12)).toBe(true);
  expect(
    proof.visible.filter((v) => v > 0.12).length / proof.visible.length,
  ).toBeGreaterThan(0.8);
  expect(errors).toEqual([]);
});
