import { test, expect, openStudio } from './fixtures';
import type { Sprite } from 'pixi.js';

test('the illustrated turnstile stays on its axle through rejection and the final helmet gag', async ({
  page,
}, info) => {
  const errors = await openStudio(page);
  const proof = await page.evaluate(async () => {
    const path = '/tests/support/dignified.ts';
    const { dignifiedLanding }: typeof import('../support/dignified') =
      await import(path);
    const c = window.__hoof;
    c.setExporting(true);
    const r = c.renderer;
    await r.loadWorld('afterlife');
    const effects = (r as unknown as { carnageEffects: { pool: Sprite[] } })
      .carnageEffects;
    const captures: { id: string; url: string }[] = [];
    const rows: {
      axleError: number;
      groundError: number;
      arms: number;
      frozen: boolean;
      replay: boolean;
      immutable: boolean;
    }[] = [];
    for (const reduced of [false, true]) {
      r.reduced = reduced;
      r.gentle = reduced;
      for (const age of [1.7, 1.8, 1.95, 2.15, 2.5, 2.85, 3.2, 3.3, 4.3, 5.3]) {
        const s = dignifiedLanding('afterlife', age, 'queue-contact');
        r.reset();
        r.draw(s, 0, s.time);
        const image = () => r.canvas.toDataURL('image/webp', 0.9);
        const live = image();
        const post = effects.pool.find(
          (p) => p.visible && p.label === 'afterlife-turnstile',
        )!;
        const arms = effects.pool.filter(
          (p) => p.visible && p.label.startsWith('afterlife-arm-'),
        );
        const axle = {
          x: post.x + (0.378 - 0.5) * post.width,
          y: post.y + (0.466 - 0.5) * post.height,
        };
        const before = JSON.stringify(s);
        r.draw(s, 0.2, s.time);
        const frozen = image() === live;
        r.reset();
        r.draw({ ...s, time: 88, sceneTime: s.time }, 0, 88);
        rows.push({
          axleError: Math.hypot(axle.x - 3072, axle.y + 144 * (1 - 0.466)),
          groundError: Math.abs(post.y + post.height * 0.5),
          arms: arms.length,
          frozen,
          replay: image() === live,
          immutable: JSON.stringify(s) === before,
        });
        if (!reduced || age === 3.3)
          captures.push({ id: `${reduced ? 'gentle-' : ''}${age}`, url: live });
      }
    }
    r.reset();
    return { captures, rows, cleared: effects.pool.every((p) => !p.visible) };
  });
  for (const shot of proof.captures)
    await info.attach(`${info.project.name}-queue-${shot.id}`, {
      body: Buffer.from(shot.url.split(',')[1], 'base64'),
      contentType: 'image/webp',
    });
  for (const row of proof.rows) {
    expect(row.axleError).toBeLessThan(0.001);
    expect(row.groundError).toBeLessThan(0.001);
    expect(row.arms).toBe(3);
    expect(row.frozen).toBe(true);
    expect(row.replay).toBe(true);
    expect(row.immutable).toBe(true);
  }
  expect(proof.cleared).toBe(true);
  expect(errors).toEqual([]);
});
