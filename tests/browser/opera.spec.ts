import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { GameState } from '../../lib/game/simulation';

test('the aria opens a shaded mouth, gives up its teeth to the solver and rewinds without residue', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const entry = '/lib/game/simulation.ts';
    const physics = '/lib/game/crash.ts';
    const seats = '/lib/game/catalogue/crew.ts';
    const { createGame, STEP }: typeof import('../../lib/game/simulation') =
      await import(entry);
    const { CrashWorld, initPhysics }: typeof import('../../lib/game/crash') =
      await import(physics);
    const { boardingOrder }: typeof import('../../lib/game/catalogue/crew') =
      await import(seats);
    await initPhysics();
    await r.prepareLevel('farm', 'buttercup');
    const s = createGame();
    // A vintage call-and-response reel. Its two honks free the jaws at 12.9 s.
    Object.assign(s, {
      contentVersion: 7,
      phase: 'landing',
      landing: 'cartwheel',
      x: 3400,
      impactX: 3400,
      reactive: true,
      launched: true,
      vx: 450,
      vy: 500,
      crew: boardingOrder('farm', 92),
    });
    const singer = r.cast.opera;
    const portrait = singer?.view.getChildByLabel('prima-donna', true);
    if (!singer || !portrait) throw new Error('No portrait');
    const stage = new CrashWorld(s);
    function until(t: number) {
      while (stage.elapsed + 0.0001 < t) stage.step(STEP);
    }
    function frame(): GameState {
      const t = stage.elapsed;
      return {
        ...s,
        time: t,
        sceneTime: t,
        phaseTime: t,
        wreck: stage.snapshot(),
      };
    }
    function draw(pose: GameState) {
      r.reset();
      r.draw(pose, 0, pose.time);
      return r.canvas.toDataURL();
    }
    try {
      for (const t of [0.15, 0.63, 1.12]) {
        until(t);
        stage.action('primary');
      }
      until(10.4);
      const first = frame();
      const open = draw(first);
      const visible = singer.view.visible && singer.response.visible;
      const shader = Reflect.get(portrait, 'shader');
      const uniforms = shader.resources.singer.uniforms;
      const voice = uniforms.uOpen;
      uniforms.uOpen = 0;
      r.app.render();
      const projected = open !== r.canvas.toDataURL();
      uniforms.uOpen = voice;
      r.app.render();
      const restored = open === r.canvas.toDataURL();
      stage.action('secondary');
      until(11.8);
      stage.action('secondary');
      until(12.69);
      draw(frame());
      const plates = singer.view.children.filter(
        (c) =>
          c.visible &&
          'texture' in c &&
          (c.texture === r.textures.upperPlate ||
            c.texture === r.textures.lowerPlate),
      );
      until(12.9);
      stage.action('primary');
      until(13.04);
      const prize = frame();
      draw(prize);
      const id = prize.wreck?.show?.duet?.bite?.bodyId;
      if (id === undefined) throw new Error('No dentures at the last bounce');
      const physical = r.bodySprites.get(id)?.texture === r.textures.teeth;
      const handedOff = plates.every((c) => !c.visible);
      r.gentle = true;
      r.reduced = true;
      draw(prize);
      const gentle = r.bodySprites.get(id)?.texture === r.textures.jaws;
      r.gentle = r.reduced = false;
      const exact = draw(first) === open;
      if (!first.wreck?.show) throw new Error('Missing crash show');
      const old = {
        ...first,
        wreck: {
          ...first.wreck,
          show: { ...first.wreck.show, duet: undefined },
        },
      };
      draw(old);
      const oldHidden = !singer.view.visible && !singer.response.visible;
      if (!('gl' in r.app.renderer)) throw new Error('No WebGL driver');
      return {
        voice,
        visible,
        projected,
        restored,
        physical,
        handedOff,
        count: plates.length,
        gentle,
        oldHidden,
        exact,
        error: r.app.renderer.gl.getError(),
      };
    } finally {
      stage.dispose();
    }
  });
  expect(result.voice).toBeGreaterThan(0.8);
  expect(result).toMatchObject({
    visible: true,
    projected: true,
    restored: true,
    physical: true,
    handedOff: true,
    count: 2,
    gentle: true,
    oldHidden: true,
    exact: true,
    error: 0,
  });
  expect(errors).toEqual([]);
});
