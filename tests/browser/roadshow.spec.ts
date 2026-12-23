import type { Sprite } from 'pixi.js';
import { WORLDS } from '../../lib/game/content';
import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('each roadshow arrives only with its own venue, animates in both directions and yields to gentle and reduced play', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const arrivals: string[] = [];
  page.on('request', (request) => {
    const id = new URL(request.url()).pathname.match(
      /\/fury\/rigs\/(\w+)\.json$/,
    )?.[1];
    if (id) arrivals.push(id);
  });
  const errors = await openFrozenScene(page);
  expect(arrivals).toEqual([]);
  const loaded = new Set<string>();
  const payoffs = new Set<string>();
  for (const { id } of [...WORLDS, ...WORLDS.slice(0, 1)]) {
    const proof = await page.evaluate(async (world) => {
      const r = window.__hoof.renderer;
      const path = '/lib/game/simulation.ts';
      const { createGame, TRACK }: typeof import('../../lib/game/simulation') =
        await import(path);
      const stage = r.roadshow;
      const previous = stage.children.find((act) => act.visible);
      const performer = previous?.children[0];
      await r.prepareLevel(world, 'buttercup');
      const uninterrupted = previous?.children[0] === performer;
      r.resize(390, 727);
      r.hudInset = 60;
      const s = createGame();
      Object.assign(s, {
        world,
        phase: 'flight',
        launched: true,
        vx: 930,
        vy: -86,
        y: -305,
      });
      const rig = stage.getChildByLabel('heckler-' + world);
      if (!rig) throw Error('No rival for ' + world);
      const ball = rig.getChildByLabel('return-to-sender', true) as Sprite;
      const spray = rig.getChildByLabel('spray-0', true) as Sprite;
      const slots = rig.children[0]?.children ?? [];
      function draw(d: number) {
        const time = 2 + d / 930;
        s.time = time;
        s.sceneTime = time;
        s.phaseTime = time - 1;
        s.x = TRACK.trampoline + 1180 + d;
        r.reset();
        r.draw(s, 0, time);
        return slots.map((slot) => [
          slot.x,
          slot.y,
          slot.rotation,
          slot.visible,
        ]);
      }
      r.gentle = false;
      r.reduced = false;
      const pose = draw(-155);
      const mark = stage.x;
      const live = stage.visible && rig.visible && !r.courseProps[0]?.visible;
      const thrower =
        ball.visible &&
        !!ball.texture.label &&
        ball.texture.label !== 'EMPTY' &&
        !spray.visible;
      const strike = draw(46);
      const planted = mark === TRACK.trampoline + 1180 && stage.x === mark;
      const souvenir = spray.visible && !ball.visible && spray.texture.label;
      const onstage = stage.children.filter((c) => c.visible).length;
      const rewind = draw(-155);
      r.gentle = true;
      draw(46);
      const clean = spray.visible && spray.texture.label;
      r.reduced = true;
      draw(46);
      const reduced = !stage.visible && r.courseProps[0]?.visible;
      r.reduced = false;
      draw(1200);
      const culled = !stage.visible;
      const parked = stage.children.every((act) => !act.children.length);
      stage.prepare(world, r.textures);
      r.reduced = true;
      draw(-155);
      const skipped = stage.children.every((act) => !act.children.length);
      r.reduced = false;
      r.gentle = false;
      const resumed = draw(-155);
      const reused =
        rig.children[0]?.children === slots &&
        rig.getChildByLabel('return-to-sender', true) === ball &&
        stage.children.every((act) => act === rig || !act.children.length);
      return {
        pose,
        planted,
        strike,
        rewind,
        live,
        thrower,
        souvenir,
        clean,
        reduced,
        culled,
        uninterrupted,
        parked,
        skipped,
        resumed,
        reused,
        onstage,
        count: stage.children.length,
      };
    }, id);
    loaded.add(id);
    expect(arrivals, id).toEqual([...loaded]);
    expect(proof.count, id).toBe(loaded.size);
    expect(proof.live, id).toBe(true);
    expect(proof.planted, id).toBe(true);
    expect(proof.thrower, id).toBe(true);
    expect(proof.onstage, id).toBe(1);
    expect(proof.strike, id).not.toEqual(proof.pose);
    expect(proof.rewind, id).toEqual(proof.pose);
    expect(proof.clean, id).toBe('donut');
    expect(proof.souvenir, id).toMatch(/^[\w-]+$/);
    expect(proof.souvenir, id).not.toBe('EMPTY');
    expect(proof.reduced, id).toBe(true);
    expect(proof.culled, id).toBe(true);
    expect(proof.uninterrupted, id).toBe(true);
    expect(proof.parked, id).toBe(true);
    expect(proof.skipped, id).toBe(true);
    expect(proof.resumed, id).toEqual(proof.pose);
    expect(proof.reused, id).toBe(true);
    if (proof.souvenir) payoffs.add(proof.souvenir);
  }
  expect(payoffs.size).toBe(WORLDS.length);
  expect(errors).toEqual([]);
});
