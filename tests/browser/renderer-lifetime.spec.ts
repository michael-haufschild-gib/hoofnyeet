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
    const art = live.textures.torso?.source;
    if (!art) throw new Error('Missing shared torso');
    const pixels = native.texture.getGlSource(art).texture;
    const listeners = [target, art].map((s) => s.listenerCount('unload'));
    const changes = () =>
      [target, target.style].map((s) => s.listenerCount('change'));
    const watching = changes();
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
        renderer.texture.getGlSource(art);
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
      if (
        [target, art].some(
          (s, i) => s.listenerCount('unload') !== listeners[i],
        ) ||
        !native.gl.isTexture(pixels)
      )
        throw new Error('The export disturbed the live uploads');
      if (changes().some((count, i) => count !== watching[i]))
        throw new Error('The retired filter still watches a pooled target');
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
    const file = '/lib/game/session/incident-output.ts';
    const {
      incidentCard,
    }: typeof import('../../lib/game/session/incident-output') = await import(
      file
    );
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

test('rotating and reducing the canvas retires oversized filter targets and reuses their handles on return', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const report = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const native = r.app.renderer;
    if (!('gl' in native)) throw new Error('Expected WebGL');
    const { gl, texture: gpuTextures, renderTarget } = native;
    const gamePath = '/lib/game/simulation.ts';
    const { createGame }: typeof import('../../lib/game/simulation') =
      await import(gamePath);
    const crashPath = '/lib/game/crash.ts';
    const { CrashWorld }: typeof import('../../lib/game/crash') = await import(
      crashPath
    );
    const state = Object.assign(createGame(), {
      phase: 'landing' as const,
      reactive: true,
      x: 2300,
      impactX: 2300,
      vx: 250,
      vy: 500,
      ability: 'blackhole' as const,
      time: 3.1,
      sceneTime: 3.1,
    });
    const crash = new CrashWorld(state);
    state.wreck = crash.snapshot();
    crash.dispose();
    Object.assign(state.wreck, { abilityReady: false, abilityAge: 0.5 });
    const draw = (stage: typeof r) => {
      stage.reset();
      stage.draw(state, 0, 3.1);
      if (!stage.impactEffects.lens.filter.enabled)
        throw new Error('Missing vortex');
      return stage.canvas.toDataURL();
    };
    await r.prepareLevel('farm', 'buttercup');
    const targets: RenderTarget[] = [];
    const monitor = {
      onRenderTargetChange(target: RenderTarget) {
        if (
          !target.isRoot &&
          target.pixelWidth * target.pixelHeight >= 1024 * 2048
        )
          targets.push(target);
      },
    };
    native.renderTarget.onRenderTargetChange.add(monitor);
    function capture(w: number, h: number) {
      r.resize(w, h, 0);
      native.resize(w, h, 2);
      targets.length = 0;
      const picture = draw(r);
      const target = targets[0];
      if (!target) throw new Error('No full-screen filter texture');
      const source = target.colorTexture;
      const texture = gpuTextures.getGlSource(source).texture;
      const buffer = renderTarget.getGpuRenderTarget(target).framebuffer;
      return {
        source,
        picture,
        texture,
        bound: () => gl.isTexture(texture) && gl.isFramebuffer(buffer),
        released: () => !gl.isTexture(texture) && !gl.isFramebuffer(buffer),
        listeners: source.listenerCount('destroy'),
      };
    }
    try {
      const portrait = capture(390, 780);
      const warm = portrait.bound();
      r.resize(391, 780, 0);
      const sameSize = portrait.bound();
      const wide = capture(780, 390);
      const rotated = portrait.released() && wide.bound();
      const back = capture(390, 780);
      const reused =
        wide.released() &&
        back.bound() &&
        back.source === portrait.source &&
        back.listeners === portrait.listeners &&
        back.texture !== portrait.texture;
      const rendererPath = '/lib/game/renderer.ts';
      const { GameRenderer }: typeof import('../../lib/game/renderer') =
        await import(rendererPath);
      const peer = new GameRenderer(document.createElement('canvas'), 2);
      let shared = false;
      try {
        await peer.load();
        await peer.prepareLevel('farm', 'buttercup');
        peer.resize(390, 780, 0);
        const other = draw(peer);
        const borrowed = !!back.source._gpuData[peer.app.renderer.uid];
        native.resize(390, 780, 1);
        shared = borrowed && back.bound() && draw(peer) === other;
      } finally {
        peer.dispose();
      }
      r.resize(320, 568, 0);
      const adapted = back.released() && !back.source.destroyed;
      const final = capture(390, 780);
      return {
        warm,
        sameSize,
        rotated,
        reused,
        shared,
        adapted,
        exact:
          back.picture === portrait.picture &&
          final.picture === portrait.picture,
        error: gl.getError(),
      };
    } finally {
      native.renderTarget.onRenderTargetChange.remove(monitor);
    }
  });
  expect(report).toEqual({
    warm: true,
    sameSize: true,
    rotated: true,
    reused: true,
    shared: true,
    adapted: true,
    exact: true,
    error: 0,
  });
  expect(errors).toEqual([]);
});
