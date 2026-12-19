import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('Buttercup folds four knees on the climb and keeps her magnetic shoe on every sole', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const sim = '/lib/game/game-state.ts';
    const { createGame }: typeof import('../../lib/game/game-state') =
      await import(sim);
    const s = createGame();
    s.phase = 'flight';
    s.reactive = s.launched = true;
    s.x = 2468;
    s.y = -301;
    s.vy = -13;
    s.equipment = ['magnet'];
    const r = window.__hoof.renderer;
    const keys = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'];
    await r.prepareLevel('farm', 'buttercup');
    const bones = keys.map((key) => r.ponyParts[key]);
    const flex = new Set<string>();
    const straight = new Set<string>();
    let gap = 0;
    function draw(t: number) {
      s.phaseTime = s.time = t;
      r.reset();
      r.draw(s, 0, t);
      for (const [i, key] of keys.entries()) {
        const leg = r.ponyParts[key];
        if (!r.pony.visible || !leg?.visible || leg !== bones[i])
          throw Error('Missing bone ' + key);
        if (leg.texture === r.ponyTexture('bentLeg')) flex.add(key);
        if (leg.texture === r.ponyTexture('straightLeg')) straight.add(key);
      }
      const hoof = r.ponyParts.frontLeg2;
      const shoe = r.gear['magnetic-horseshoe'];
      if (!hoof || !shoe?.visible) throw Error('Lost the shoe');
      const here = hoof.toGlobal({
        x: 0,
        y: hoof.texture.height * (0.985 - hoof.anchor.y),
      });
      const there = shoe.toGlobal({ x: 0, y: 0 });
      gap = Math.max(gap, Math.hypot(here.x - there.x, here.y - there.y));
    }
    draw(2.24);
    const capture = r.canvas.toDataURL();
    for (let i = 0; i < 24; i++) draw(2 + i / 20);
    draw(2.24);
    return {
      same: capture === r.canvas.toDataURL(),
      gap,
      bent: flex.size,
      straight: straight.size,
    };
  });
  expect(report).toMatchObject({ same: true, bent: 4, straight: 4 });
  expect(report.gap).toBeLessThan(0.01);
  expect(errors).toEqual([]);
});
