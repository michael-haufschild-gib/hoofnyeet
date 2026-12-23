import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { GameState } from '../../lib/game/game-state';
import type { Container, WebGLRenderer } from 'pixi.js';

test.use({ preload: false });

test('a cut from the Martian pilot to the silent picture and back replays both performances exactly', async ({
  page,
}) => {
  const assets: string[] = [];
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname.replace(/avif$/, 'webp');
    if (path.startsWith('/arcade/kit-')) assets.push(path);
  });
  const faults = await openFrozenScene(page);
  expect(assets).toEqual([]);
  // Separate the real cold title from the common sheets assembled when
  // the renderer is first needed. Neither can fetch a guest's costume.
  await page.evaluate(async () => {
    await window.__hoof.prepareRenderer();
  });
  const common = ['dental', 'heckle', 'jury', 'lens', 'pulp'].map(
    (name) => '/arcade/kit-' + name + '.webp',
  );
  expect(assets.toSorted()).toEqual(common);
  const proof = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const sim = '/lib/game/simulation.ts';
    const {
      createGame,
      act,
      startGame,
      stepGame,
      jumpTarget,
    }: typeof import('../../lib/game/simulation') = await import(sim);
    const show = async (opening: 'saucer' | 'cinema') => {
      const bill = { opening, apex: 'shoal', finale: 'carriage' } as const;
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        'spring',
        undefined,
        bill,
      );
      const s = createGame();
      startGame(s);
      Object.assign(s, { bill, reactive: true });
      const sampled: GameState[] = [];
      for (let n = 0; n < 2200; n++) {
        if (s.phase === 'runup') {
          if (n % 20 === 0) act(s, 'primary');
          if (s.x >= jumpTarget(s).center) act(s, 'secondary');
        }
        if (s.phase === 'flight') {
          const target = [0.4, 1.4, 1.93, 4.04][sampled.length];
          if (target !== undefined && s.phaseTime >= target)
            sampled.push({
              ...s,
              sceneTime: s.time,
              rings: [...s.rings],
              events: [],
            });
          if (s.phaseTime > 0.82 && s.phaseTime < 0.84) act(s, 'secondary');
          if (sampled.length === 4) break;
        }
        stepGame(s);
      }
      return sampled;
    };
    const shown = (node: Container): boolean =>
      node.visible &&
      node.renderable &&
      node.alpha > 0.04 &&
      (!node.parent || shown(node.parent));
    const visible = (label: string) => {
      const node = r.scene.getChildByLabel(label, true);
      if (!node) throw new Error('Missing actor ' + label);
      return shown(node);
    };
    const paint = (state?: GameState) => {
      if (!state) throw new Error('No flight frame');
      r.reset();
      r.draw({ ...state, time: 400 }, 0.6, 99);
      return {
        image: r.canvas.toDataURL('image/webp', 0.78),
        filters: r.scene.filters?.filter((f) => f.enabled).length,
        laser: visible('plasma'),
        pilot: visible('escape'),
        cloud: visible('weather-inspector'),
      };
    };
    const invasion = await show('saucer');
    const fire = paint(invasion[0]),
      home = paint(invasion[1]),
      pilot = paint(invasion[2]);
    const film = await show('cinema');
    const silver = paint(film[0]);
    const director = visible('nickelodeon');
    const rip = paint(film[1]);
    const tomato = visible('tomato');
    const clear = paint(film[3]);
    const exited = !visible('nickelodeon');
    const exact =
      rip.image === paint(film[1]).image &&
      pilot.image === paint(invasion[2]).image &&
      fire.image === paint(invasion[0]).image;
    return {
      atStart: fire.laser && !fire.pilot,
      flipped: home.laser && home.image !== fire.image,
      escaped: pilot.pilot && !pilot.laser,
      changedStage: director && !silver.laser && !silver.pilot,
      picture: tomato && silver.image !== rip.image,
      filters: [silver.filters, rip.filters, clear.filters],
      cloud: [fire, home, pilot, silver, rip, clear].some((q) => q.cloud),
      exited,
      exact,
      error: (r.app.renderer as WebGLRenderer).gl.getError(),
    };
  });
  expect(proof).toEqual({
    atStart: true,
    flipped: true,
    escaped: true,
    changedStage: true,
    picture: true,
    filters: [1, 1, 0],
    cloud: false,
    exited: true,
    exact: true,
    error: 0,
  });
  expect(assets.slice(common.length)).toEqual([
    '/arcade/kit-saucer.webp',
    '/arcade/kit-cinema.webp',
  ]);
  expect(faults).toEqual([]);
});
