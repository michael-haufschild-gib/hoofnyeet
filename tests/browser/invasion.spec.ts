import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { GameState } from '../../lib/game/game-state';

test('one saucer sheet feeds the planet, returns all three passengers and clears before the boot', async ({
  page,
}) => {
  const kits: string[] = [];
  page.on('request', (request) => {
    const key = new URL(request.url()).pathname.replace(/avif$/, 'webp');
    if (key.startsWith('/arcade/kit-')) kits.push(key);
  });
  const errors = await openFrozenScene(page);
  expect(kits).not.toContain('/arcade/kit-saucer.webp');
  const common = kits.length;
  const proof = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const physics = '/lib/game/crash.ts';
    const landing = '/tests/support/landing.ts';
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      physics
    );
    const { drop }: typeof import('../support/landing') = await import(landing);
    await initPhysics();
    const bill = {
      opening: 'saucer',
      apex: 'shoal',
      finale: 'invasion',
    } as const;
    await r.prepareLevel(
      'farm',
      'buttercup',
      undefined,
      'spring',
      undefined,
      bill,
    );
    const layer = r.cast.invasion?.view;
    if (!layer) throw new Error('No planet on the guest list');
    const actor = (name: string) =>
      layer.children.some(
        (c) => c.visible && 'texture' in c && c.texture === r.textures[name],
      );
    const { state, wreck } = drop({ finale: 'invasion' });
    state.bill = bill;
    const frame = (t: number): GameState => {
      while (wreck.elapsed + 1e-6 < t) wreck.step(1 / 120);
      return {
        ...state,
        bill,
        time: t,
        phaseTime: t,
        sceneTime: t,
        wreck: wreck.snapshot(),
      };
    };
    const draw = (pose: GameState) => {
      r.reset();
      r.draw(pose, 0, 800);
    };
    try {
      r.resize(846, 520, 44);
      const second = frame(10.21);
      draw(second);
      const waiting = layer.visible && actor('beef') && !actor('slug');
      const image = r.canvas.toDataURL();
      layer.visible = false;
      r.app.render();
      const ink = image !== r.canvas.toDataURL();
      wreck.action('primary');
      draw(frame(10.55));
      const swallowed = !actor('beef');
      const finale = frame(12.78);
      draw(finale);
      const punchline = ['slug', 'beef', 'pilot', 'bloomers'].every(actor);
      r.gentle = r.reduced = true;
      draw(finale);
      const calm =
        actor('panicEgg') &&
        actor('frosty') &&
        !actor('pilot') &&
        !actor('beef');
      r.gentle = r.reduced = false;
      draw(frame(14.37));
      const exit = !layer.visible && r.cast.finish.view.visible;
      draw(second);
      const exact = image === r.canvas.toDataURL();
      const old = second.wreck;
      if (!old?.show?.bank) throw new Error('Missing bank');
      const bank = { ...old.show.bank, encore: undefined, untimed: undefined };
      draw({ ...second, wreck: { ...old, show: { ...old.show, bank } } });
      if (!('gl' in r.app.renderer)) throw new Error('WebGL missing');
      return {
        behind: r.scene.getChildIndex(layer) < r.scene.getChildIndex(r.world),
        waiting,
        ink,
        swallowed,
        punchline,
        calm,
        exit,
        exact,
        legacy: !layer.visible,
        error: r.app.renderer.gl.getError(),
      };
    } finally {
      wreck.dispose();
    }
  });
  expect(proof).toEqual({
    behind: true,
    waiting: true,
    ink: true,
    swallowed: true,
    punchline: true,
    calm: true,
    exit: true,
    exact: true,
    legacy: true,
    error: 0,
  });
  expect(kits.slice(common)).toEqual(['/arcade/kit-saucer.webp']);
  expect(errors).toEqual([]);
});

test('Saturn sucks the mushroom cloud out of the first bite and leaves the helmet duck', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const frames = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const physics = '/lib/game/crash.ts',
      landing = '/tests/support/landing.ts';
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      physics
    );
    const { drop }: typeof import('../support/landing') = await import(landing);
    await initPhysics();
    const { state, wreck } = drop({
      version: 10,
      finale: 'invasion',
      seed: 1833620780,
    });
    try {
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        'spring',
        undefined,
        state.bill,
      );
      const layer = r.cast.invasion?.view;
      const { nuclear } = r.impactEffects;
      const cloud = nuclear.view.getChildByLabel('nuclear-mushroom-cloud');
      if (!cloud || !layer) throw Error('Missing supper');
      const draw = (s: GameState) => {
        r.reset();
        r.draw(s, 0, 900);
        const rect = cloud.getBounds();
        return {
          visible: nuclear.view.visible && cloud.visible,
          height: rect.height,
          width: rect.width,
          planet: layer.visible,
          duck: nuclear.foreground.visible,
        };
      };
      const frame = (at: number): GameState => {
        while (wreck.elapsed + 1e-5 < at) wreck.step(1 / 120);
        wreck.drain();
        return {
          ...state,
          phaseTime: at,
          time: at,
          sceneTime: at,
          wreck: wreck.snapshot(),
        };
      };
      const full = draw(frame(7.98));
      const half = frame(8.46);
      const sip = draw(half);
      const image = r.canvas.toDataURL();
      const pose = frame(8.97);
      const first = draw(pose);
      const old = draw({ ...pose, contentVersion: 9 });
      r.reduced = true;
      const still = draw(pose);
      r.reduced = false;
      draw(half);
      return {
        full,
        sip,
        first,
        old,
        still,
        same: image === r.canvas.toDataURL(),
      };
    } finally {
      wreck.dispose();
    }
  });
  expect(frames.full.visible).toBe(true);
  expect(frames.sip.planet).toBe(true);
  expect(frames.sip.visible).toBe(true);
  expect(frames.sip.width).toBeLessThan(frames.full.width * 0.78);
  expect(frames.first).toMatchObject({
    visible: false,
    planet: true,
    duck: true,
  });
  expect(frames.still).toMatchObject({
    visible: false,
    planet: true,
    duck: true,
  });
  expect(frames.old.visible).toBe(true);
  expect(frames.same).toBe(true);
  expect(errors).toEqual([]);
});
