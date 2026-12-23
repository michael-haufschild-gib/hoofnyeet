import { expect, test } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('the ambulance stays on the road at phone speed with separate wheel impacts and a reversible drive-by', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const fixture = '/tests/support/landing.ts',
      simPath = '/lib/game/simulation.ts';
    const { drop }: typeof import('../support/landing') = await import(fixture);
    const {
      STEP,
      applyCrashFrame,
      stepGame,
    }: typeof import('../../lib/game/simulation') = await import(simPath);
    const { state, wreck } = drop({ seed: 130, version: 11, catches: 0 });
    const r = window.__hoof.renderer;
    try {
      await r.prepareLevel(
        state.world,
        'buttercup',
        undefined,
        state.ability,
        undefined,
        state.bill,
        state.equipment,
      );
      await r.prepareCompany();
      const road = r.deluge?.road;
      if (!road) throw Error('Road missing');
      const sounds: string[] = [];
      const poses = new Map<string, typeof state>();
      // Keep the solver at 120 Hz but present just 15 frames per second.
      for (let tick = 0; tick < 510; tick++) {
        stepGame(state, STEP);
        wreck.step(STEP);
        const w = wreck.snapshot();
        applyCrashFrame(state, w);
        for (const e of wreck.drain())
          if (e.sound?.startsWith('road-')) sounds.push(e.sound);
        if (tick % 8) continue;
        const a = w.road?.van;
        const prop = w.road?.guest;
        let key = prop && !prop.hit ? 'approach' : 'empty';
        if (a) key = a.rear ? 'rear' : a.front ? 'front' : 'chase';
        if (a?.release) key = 'out';
        poses.set(key, structuredClone(state));
      }
      const draw = (id: string, gentle = false, reduced = false) => {
        const s = poses.get(id);
        if (!s) throw Error('Missing road frame ' + id);
        r.gentle = gentle;
        r.reduced = reduced;
        r.initialized = false;
        r.draw(s, 0, s.time);
        const car = road.front.getChildByLabel('ambulance');
        const wet = (side: string) =>
          !!car?.getChildByLabel(side + '-hub')?.getChildByLabel('wet-rubber')
            ?.visible;
        const a = s.wreck?.road?.van;
        const error =
          a && car
            ? Math.abs(car.x - r.world.x - a.x * r.zoom) +
              Math.abs(car.y - r.world.y)
            : 0;
        return {
          fore: wet('front'),
          aft: wet('rear'),
          error,
          over: road.front.visible && !!car?.visible,
          cast: road.back.visible,
          order:
            r.app.stage.getChildIndex(road.front) >
            r.app.stage.getChildIndex(r.breakout),
        };
      };
      const approach = draw('approach'),
        chase = draw('chase'),
        front = draw('front');
      const rear = draw('rear'),
        out = draw('out'),
        rewind = draw('front');
      const easy = draw('rear', true, true);
      const back = draw('approach');
      return { sounds, approach, chase, front, rear, out, rewind, easy, back };
    } finally {
      wreck.dispose();
    }
  });
  expect(result.sounds).toEqual([
    'road-chase',
    'road-front',
    'road-rear',
    'road-clear',
  ]);
  expect(result.approach).toMatchObject({ cast: true, over: false });
  expect(result.chase).toMatchObject({
    fore: false,
    aft: false,
    over: true,
    order: true,
  });
  expect(result.front).toMatchObject({ fore: true, aft: false, over: true });
  expect(result.rear).toMatchObject({ fore: true, aft: true, over: true });
  expect(result.out).toMatchObject({ fore: true, aft: true });
  expect(result.rewind).toEqual(result.front);
  expect(result.easy).toMatchObject({ fore: false, aft: false, over: true });
  expect(result.back).toMatchObject({ cast: true, over: false });
  for (const pose of [result.chase, result.front, result.rear, result.out])
    expect(pose.error).toBeLessThan(0.2);
  expect(errors).toEqual([]);
});
