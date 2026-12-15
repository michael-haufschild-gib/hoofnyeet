import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { BodyPose, CrashFrame } from '../../lib/game/catalogue/wreck';

test('a high-flying eyeball stays in print with a visible brass rim, moving partner and crisp close-up after seeking', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const file = '/lib/game/game-state.ts';
    const { createGame }: typeof import('../../lib/game/game-state') =
      await import(file);
    const r = window.__hoof.renderer;
    await r.prepareLevel('farm', 'buttercup');
    const game = createGame();
    const x = 14105,
      y = -6187;
    const part = (
      id: number,
      name: string,
      dx: number,
      dy: number,
      size: number,
    ): BodyPose => ({
      id,
      part: name,
      x: x + dx,
      y: y + dy,
      w: size,
      h: size,
      angle: Math.PI / 5,
      tint: 0xffffff,
      alpha: 1,
      boss: false,
    });
    const wreck: CrashFrame = {
      bodies: [
        part(0, 'eyeball-right', 0, 0, 21),
        part(1, 'eggatha', 136, 38, 94),
      ],
      time: 4.52,
      kicks: 0,
      abilityReady: false,
      abilityAge: 3.41,
      focusId: 0,
      focusX: x,
      focusY: y,
      velocityX: 915,
      velocityY: -385,
      bossHits: 0,
      havoc: 1080,
      caption: '',
      flash: 0,
      synergy: '',
      show: {
        waiting: [],
        calls: 2,
        bounces: 2,
        perfect: 2,
        volunteers: 0,
        duet: {},
        polka: {
          at: 4.21,
          index: 1,
          chain: 2,
          friend: 'eggatha',
          bodyId: 1,
          leadId: 0,
        },
      },
    };
    Object.assign(game, {
      phase: 'landing',
      world: 'farm',
      x,
      y: 0,
      impactX: x - 3200,
      phaseTime: wreck.time,
      landing: 'cartwheel',
      launched: true,
      reactive: true,
      sceneTime: 17.76,
      wreck,
    });
    const shot = () => {
      r.reset();
      r.draw(game, 0, game.time);
      return r.canvas.toDataURL();
    };
    const raw = JSON.stringify(wreck);
    const first = shot();
    const view = r.monocle?.view;
    const frame = r.framing;
    const eye = r.bodySprites.get(0);
    const guest = r.bodySprites.get(1);
    const bow = r.cast.encore.view.getChildByLabel('polka-dot-bow');
    if (!frame || !eye || !guest || !view || !bow)
      throw new Error('Incomplete close-up');
    const measured = {
      naked: frame.zoom * 21,
      eye: frame.zoom * eye.width,
      guest: frame.zoom * guest.width,
      rim: view.visible && view.x === x && view.y === y,
      bow: bow.visible,
      target: eye.x === x && eye.y === y && guest.x > eye.x,
    };
    view.visible = false;
    r.app.render();
    const printed = first !== r.canvas.toDataURL();
    if (!wreck.show) throw new Error('No show');
    game.wreck = { ...wreck, show: { ...wreck.show, polka: undefined } };
    const oldShot = shot();
    const hidden = !view.visible && !bow.visible;
    game.wreck = wreck;
    const revisited = shot();
    return {
      ...measured,
      hidden,
      printed,
      different: first !== oldShot,
      rewind: first === revisited,
      unchanged: raw === JSON.stringify(wreck),
    };
  });
  expect(result.naked).toBeLessThan(4);
  expect(result.eye).toBeGreaterThan(30);
  expect(result.guest).toBeGreaterThan(12);
  expect(result).toMatchObject({
    printed: true,
    rim: true,
    bow: true,
    target: true,
    hidden: true,
    rewind: true,
    different: true,
    unchanged: true,
  });
  expect(errors).toEqual([]);
});
