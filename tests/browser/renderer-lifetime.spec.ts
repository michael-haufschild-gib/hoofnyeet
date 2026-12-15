import type { RenderTarget, TextureSource } from 'pixi.js';
import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('retired WebGL1 and WebGL2 pictures release their filter listeners without breaking a live game', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const live = window.__hoof.renderer;
    const native = live.app.renderer;
    if (!('gl' in native)) throw new Error('Expected a live WebGL picture');
    const file = '/lib/game/renderer.ts';
    const { GameRenderer }: typeof import('../../lib/game/renderer') =
      await import(file);
    const path = '/lib/game/effects/shaders/prepare-pipelines.ts';
    const {
      prepareFilters,
    }: typeof import('../../lib/game/effects/shaders/prepare-pipelines') =
      await import(path);
    const targets = new Set<TextureSource>();
    const monitor = {
      onRenderTargetChange(target: RenderTarget) {
        if (!target.isRoot) targets.add(target.colorTexture);
      },
    };
    const probe = () =>
      prepareFilters(native, [live.impactEffects.lens.filter]);
    native.renderTarget.onRenderTargetChange.add(monitor);
    try {
      probe();
    } finally {
      native.renderTarget.onRenderTargetChange.remove(monitor);
    }
    const target = Array.from(targets).find((source) => !source.destroyed);
    if (!target) throw new Error('No live recycled filter target');
    const before = target.listeners('destroy');
    const versions: number[] = [];
    for (const legacy of [true, false]) {
      const surface = document.createElement('canvas');
      // A canvas cannot change its context type after the first binding.
      if (
        legacy &&
        !surface.getContext('webgl', {
          alpha: false,
          antialias: true,
          stencil: true,
        })
      )
        throw new Error('No WebGL1 context');
      const peer = new GameRenderer(surface, 1);
      try {
        await peer.load();
        const renderer = peer.app.renderer;
        if (!('gl' in renderer)) throw new Error('Expected WebGL export');
        versions.push(renderer.context.webGLVersion);
        prepareFilters(renderer, [peer.impactEffects.lens.filter]);
        if (target.listenerCount('destroy') !== before.length + 1)
          throw new Error('The export did not borrow the live filter');
        const gl = renderer.gl;
        const release = gl.getExtension('WEBGL_lose_context');
        peer.dispose();
        if (release && !gl.isContextLost())
          throw new Error('The retired picture kept a context');
      } finally {
        peer.dispose();
      }
      probe();
      const after = target.listeners('destroy');
      if (
        after.length !== before.length ||
        before.some((listener, i) => listener !== after[i])
      )
        throw new Error('A retired renderer changed the live subscriptions');
      live.app.render();
    }
    return {
      versions,
      lost: native.gl.isContextLost(),
      error: native.gl.getError(),
    };
  });
  expect(report).toEqual({ versions: [1, 2], lost: false, error: 0 });
  expect(errors).toEqual([]);
});

test('losing the last draw of a photograph falls back to an illustration and frees its backing store', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const file = '/lib/game/sharing.ts';
    const { incidentCard }: typeof import('../../lib/game/sharing') =
      await import(file);
    const c = window.__hoof;
    const proto: typeof c.renderer = Object.getPrototypeOf(c.renderer);
    const nativeDraw = Reflect.get(proto, 'draw');
    const pen = CanvasRenderingContext2D.prototype;
    const nativeType = Reflect.get(pen, 'fillText');
    const words: string[] = [];
    const photos: HTMLCanvasElement[] = [];
    try {
      proto.draw = function (...args) {
        Reflect.apply(nativeDraw, this, args);
        if (this === c.renderer || !('gl' in this.app.renderer)) return;
        const ext = this.app.renderer.gl.getExtension('WEBGL_lose_context');
        if (!ext) throw new Error('No loss extension');
        photos.push(this.canvas);
        ext.loseContext();
      };
      pen.fillText = function (text, ...args) {
        if (/PHOTO FINISH|ARTIST’S IMPRESSION/.test(text)) words.push(text);
        Reflect.apply(nativeType, this, [text, ...args]);
      };
      const photo = await incidentCard({
        frames: [{ ...c.state, phase: 'flight', time: 1, x: 2500, y: -160 }],
        duration: 0,
        events: [],
      });
      return {
        words,
        dimensions: photos.map(({ width, height }) => [width, height]),
        type: photo.type,
      };
    } finally {
      proto.draw = nativeDraw;
      pen.fillText = nativeType;
    }
  });
  expect(result).toEqual({
    words: ['ARTIST’S IMPRESSION'],
    dimensions: [[0, 0]],
    type: 'image/png',
  });
  expect(errors).toEqual([]);
});

test('idle art collection deletes native images and subscriptions on every new upload', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const live = window.__hoof.renderer;
    const native = live.app.renderer;
    if (!('gl' in native)) throw new Error('Expected a WebGL picture');
    const { gl, gc } = native;
    await live.prepareLevel('farm', 'buttercup');
    const sky = live.backgrounds.get('farm')?.source;
    const boot = live.textures['stomp-farm']?.source;
    if (!sky || !boot) throw new Error('Missing pictures');
    const pixels = sky.resource;
    const count = () => sky.listenerCount('update');
    const before = count();
    const stillHere = native.texture.getGlSource(boot).texture;
    const visits = [];
    for (let i = 0; i < 4; i++) {
      const tex = native.texture.getGlSource(sky).texture;
      if (!gl.isTexture(tex)) throw new Error('Missing sky on arrival');
      sky._gcLastUsed = performance.now() - gc.maxUnusedTime - 1;
      gc.run();
      const deleted = !gl.isTexture(tex);
      const dormant = count();
      const retained = gl.isTexture(stillHere);
      await live.prepareLevel('farm', 'buttercup');
      const next = native.texture.getGlSource(sky).texture;
      visits.push({
        deleted,
        retained,
        removed: before - dormant,
        same: pixels === sky.resource,
        reloaded: tex !== next && gl.isTexture(next),
        added: count() - before,
      });
    }
    return { visits, error: gl.getError() };
  });
  expect(result.error).toBe(0);
  for (const visit of result.visits)
    expect(visit).toEqual({
      deleted: true,
      retained: true,
      removed: 1,
      same: true,
      reloaded: true,
      added: 0,
    });
  expect(errors).toEqual([]);
});
