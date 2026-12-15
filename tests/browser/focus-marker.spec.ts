import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { BodyPose, CrashFrame } from '../../lib/game/catalogue/wreck';
import type { GameState } from '../../lib/game/simulation';

test('the player, marker lettering and rebound prompt all paint through an opaque pileup', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const rows = await page.evaluate(async () => {
    const simPath = '/lib/game/simulation.ts';
    const beatPath = '/lib/game/catalogue/crash-show.ts';
    const { createGame } = await import(simPath);
    const { RHYTHM } = await import(beatPath);
    const c = window.__hoof;
    const r = c.renderer;
    r.hat = 'party';
    await r.prepareLevel('farm', 'buttercup');
    const s: GameState = createGame();
    Object.assign(s, {
      phase: 'landing',
      landing: 'accordion',
      launched: true,
      reactive: true,
      time: RHYTHM.first,
      sceneTime: RHYTHM.first,
      x: 2500,
      impactX: 2310,
    });
    const part = (
      id: number,
      name: string,
      w: number,
      h: number,
      angle: number,
    ): BodyPose => ({
      id,
      part: name,
      x: 2500,
      y: -79,
      angle,
      w,
      h,
      tint: 0xffffff,
      alpha: 1,
      boss: false,
    });
    const pile: CrashFrame = {
      bodies: [
        part(0, 'offended-head', 72, 67, -0.33),
        part(1, 'skeletal-torso', 108, 65, 1.5),
        part(2, 'baler', 124, 145, -0.6),
        part(3, 'piano', 139, 160, 0.18),
      ],
      time: RHYTHM.first,
      focusId: 0,
      headId: 0,
      focusX: 2500,
      focusY: -79,
      kicks: 0,
      show: { waiting: [], calls: 0, bounces: 0, perfect: 0, volunteers: 0 },
      abilityReady: true,
      abilityAge: 0,
      havoc: 90,
      bossHits: 0,
      caption: '',
      flash: 0,
      synergy: '',
    };
    s.wreck = pile;
    // Count pixels the rider and label contribute to the presented image.
    // A visible flag or even a correct transform won't catch an opaque cover.
    const crop = document.createElement('canvas');
    crop.width = crop.height = 80;
    const ctx = crop.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Missing canvas readback');
    const sample = (box: {
      x: number;
      y: number;
      width: number;
      height: number;
    }) => {
      const sx = r.canvas.width / r.w;
      const sy = r.canvas.height / r.h;
      ctx.drawImage(
        r.canvas,
        box.x * sx,
        box.y * sy,
        box.width * sx,
        box.height * sy,
        0,
        0,
        80,
        80,
      );
      return ctx.getImageData(0, 0, 80, 80).data;
    };
    const change = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
      let count = 0;
      for (let i = 0; i < a.length; i += 4) {
        const delta =
          Math.abs((a[i] ?? 0) - (b[i] ?? 0)) +
          Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)) +
          Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0));
        if (delta > 45) count++;
      }
      return count / (a.length / 4);
    };
    const results = [];
    for (const [width, height, hud, caption, distant, reduced] of [
      [1280, 620, 112, 52, false, false],
      [390, 735, 144, 56, true, false],
      [320, 510, 126, 46, false, true],
      [568, 216, 80, 29, true, true],
      [653, 259, 64, 34, true, true],
    ] as const) {
      pile.carnage = distant
        ? {
            attachments: [],
            cues: [
              {
                id: 'locate',
                kind: 'landing',
                stage: 0,
                at: 0,
                x: 2240,
                y: 0,
                seed: 47,
                power: 1,
                landing: 'accordion',
                world: 'farm',
                encore: 1,
              },
            ],
          }
        : undefined;
      r.reset();
      r.hudInset = hud;
      r.resize(width, height, caption);
      r.reduced = reduced;
      r.draw(s, 0, s.time);
      const active = r.bodySprites.get(0);
      if (!active) throw new Error('Missing controlled head');
      const plate = r.playerMarker.getBounds();
      const rider = active.getBounds();
      const cue = r.cast.encore.timing;
      const text = cue.getBounds();
      const ring = r.cast.encore.view.getChildByLabel('rebound-ring');
      const readable =
        cue.visible &&
        ring?.visible &&
        Math.hypot(
          Math.max(0, text.minX - ring.x, ring.x - text.maxX),
          Math.max(0, text.minY - ring.y, ring.y - text.maxY),
        ) >
          ring.scale.x * 60 &&
        (text.maxX < plate.minX ||
          text.minX > plate.maxX ||
          text.maxY < plate.minY ||
          text.minY > plate.maxY);
      const safe =
        plate.minX > 0 &&
        plate.maxX < width &&
        plate.minY > hud &&
        plate.maxY < height - caption;
      const url = r.canvas.toDataURL('image/webp', 0.91);
      const head = sample(rider);
      const lettering = sample(plate);
      active.visible = r.playerLabel.visible = false;
      r.app.render();
      const subject = change(head, sample(rider));
      const label = change(lettering, sample(plate));
      r.draw({ ...s, time: 100 }, 1, 100);
      results.push({
        width,
        url,
        readable,
        safe,
        subject,
        label,
        frozen: url === r.canvas.toDataURL('image/webp', 0.91),
      });
    }
    c.setExporting(false);
    return results;
  });
  for (const { url, ...row } of rows) {
    await info.attach('player-pileup-' + row.width, {
      body: Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'),
      contentType: url.startsWith('data:image/webp')
        ? 'image/webp'
        : 'image/png',
    });
    const details = JSON.stringify(row);
    expect(row.safe, details).toBe(true);
    expect(row.readable, details).toBe(true);
    expect(row.frozen, details).toBe(true);
    expect(row.subject, details).toBeGreaterThan(0.2);
    expect(row.label, details).toBeGreaterThan(0.035);
  }
  expect(rows).toHaveLength(5);
  expect(errors).toEqual([]);
});
