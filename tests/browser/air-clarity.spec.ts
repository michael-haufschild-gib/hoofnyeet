import type { GameState } from '../../lib/game/simulation';
import { expect, test } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('hot passenger clears the score and boards behind the pony without moving its touch target', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const frames = await page.evaluate(async () => {
    const sim = '/lib/game/simulation.ts';
    const crew = '/lib/game/catalogue/crew.ts';
    const { act, createGame }: typeof import('../../lib/game/simulation') =
      await import(sim);
    const {
      boardingOrder,
      GATE,
    }: typeof import('../../lib/game/catalogue/crew') = await import(crew);
    const r = window.__hoof.renderer;
    await r.prepareLevel('carnival', 'buttercup');
    const s: GameState = {
      ...createGame(),
      world: 'carnival',
      phase: 'flight',
      launched: true,
      reactive: true,
      contentVersion: 10,
      time: 5,
      x: 3126,
      y: -815,
      vx: 520,
      vy: -120,
      bill: { opening: 'inspector', apex: 'cannon', finale: 'surgery' },
      crew: boardingOrder('carnival', 7),
    };
    act(s, 'primary');
    s.time += 0.16;
    r.cast.follow = (shot) => {
      shot.live = true;
    };
    const rows = [];
    // Playable canvas and occupied HUD in 320×568, 375×667 and 568×320.
    for (const [w, h, hud] of [
      [320, 471, 122],
      [375, 570, 131],
      [568, 255, 80],
    ] as const) {
      r.resize(w, h, 0);
      r.hudInset = hud;
      for (const reduced of [false, true]) {
        r.reduced = reduced;
        // Seek back across boarding too, so restored actors cannot lose a layer.
        for (const remaining of [1, 0.52, 0.25, 0.08, 0, 0.6]) {
          s.phaseTime = GATE.first - remaining;
          r.reset();
          r.draw(s, 0, s.time);
          const { front, bubble, wake, action, dial } = r.cast.parade;
          const judge = r.routineShow.front.children.find(
            (child) => child.visible,
          );
          if (!judge || !r.routineShow.front.visible)
            throw Error('Missing judge');
          const card = judge.getBounds();
          const guest = bubble.getBounds();
          const shot = r.cast.lastShot;
          if (!shot) throw Error('Missing player position');
          rows.push({
            w,
            reduced,
            remaining,
            clear: Math.max(card.left - guest.right, guest.top - card.bottom),
            behind: bubble.parent === wake && wake.visible,
            hot: front.visible && bubble.visible && !!action && !dial.visible,
            center: Math.min(
              bubble.x,
              w - bubble.x,
              bubble.y - hud,
              h - bubble.y,
            ),
            contact: Math.hypot(bubble.x - shot.x, bubble.y - shot.y),
            offset: Math.hypot(
              (guest.left + guest.right) / 2 - bubble.x,
              (guest.top + guest.bottom) / 2 - bubble.y,
            ),
            edge: Math.min(
              guest.left,
              w - guest.right,
              guest.top - hud,
              h - guest.bottom,
            ),
          });
        }
      }
    }
    return rows;
  });
  for (const f of frames) {
    const detail = JSON.stringify(f);
    expect(f.hot, detail).toBe(true);
    expect(f.offset, detail).toBeLessThan(1);
    expect(f.center, detail).toBeGreaterThan(0);
    if (f.remaining < 0.2) {
      // At contact the target follows the pony, even at the HUD's edge.
      expect(f.behind, detail).toBe(true);
      if (f.remaining === 0) expect(f.contact, detail).toBeLessThan(0.01);
    } else {
      expect(f.behind, detail).toBe(false);
      expect(f.clear, detail).toBeGreaterThan(1);
      expect(f.edge, detail).toBeGreaterThanOrEqual(0);
    }
  }
  expect(errors).toEqual([]);
});
