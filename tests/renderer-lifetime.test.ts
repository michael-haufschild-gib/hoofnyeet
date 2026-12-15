import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasCachedCanvasTexture,
  TexturePool,
  Ticker,
  WebGLRenderer,
} from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';

// Stand in for the native driver. Real Pixi still owns the render target,
// its listeners, canvas cache, scheduler and context lifetime.
class Context {
  lost = 0;
  getParameter() {
    return 8;
  }
  getShaderParameter() {
    return true;
  }
  getShaderPrecisionFormat() {
    return { precision: 23 };
  }
  getContextAttributes() {
    return { stencil: true };
  }
  isContextLost() {
    return this.lost > 0;
  }
  getExtension(name: string) {
    if (name !== 'WEBGL_lose_context') return null;
    return { loseContext: () => this.lost++ };
  }
}
class LegacyContext extends Context {}

function driver(context: Context) {
  const noop = () => {};
  return new Proxy(context, {
    get: (target, key) => Reflect.get(target, key) ?? noop,
  });
}

class Surface extends EventTarget {
  style = {};
  private readonly gl = driver(new Context());
  remove() {}
  getContext() {
    return this.gl;
  }
}

Object.assign(globalThis, {
  HTMLCanvasElement: Surface,
  WebGLRenderingContext: LegacyContext,
  requestAnimationFrame: () => 1,
  cancelAnimationFrame() {},
  addEventListener() {},
  removeEventListener() {},
  window: globalThis,
  document: Object.assign(new EventTarget(), {
    createElement: () => new Surface(),
  }),
});

void test('a borrowed filter target forgets each retired renderer and keeps the active game and other listeners', async () => {
  const texture = TexturePool.getOptimalTexture(16, 16, 1, false);
  const { source } = texture;
  const live = new WebGLRenderer();
  await live.init({
    canvas: document.createElement('canvas'),
    skipExtensionImports: true,
  });
  live.renderTarget.bind(texture);
  const other = () => assert.fail('a peer destroyed the live filter');
  source.once('destroy', other);
  const before = source.listeners('destroy');
  for (let i = 0; i < 2; i++) {
    const peer = new WebGLRenderer();
    await peer.init({
      canvas: document.createElement('canvas'),
      skipExtensionImports: true,
    });
    peer.renderTarget.bind(texture);
    assert.equal(source.listenerCount('destroy'), before.length + 1);
    const gl = peer.gl;
    peer.destroy();
    assert.equal(gl.isContextLost(), true);
    assert.deepEqual(source.listeners('destroy'), before);
    live.renderTarget.bind(texture);
  }
  source.off('destroy', other);
  live.destroy();
  assert.equal(source.listenerCount('destroy'), 0);
  TexturePool.returnTexture(texture);
});

// Pixi probes a separate canvas. A browser can pass that check and still
// refuse the additional canvas requested by an export.
void test('a browser refusing the export surface cannot retain a canvas or start a permanent animation callback on each retry', async () => {
  const surface = document.createElement('canvas');
  const attempted: string[] = [];
  Object.assign(surface, {
    getContext(name: string) {
      attempted.push(name);
      return null;
    },
  });
  const before = Ticker.system.count;
  const r = new GameRenderer(surface, 1);
  await assert.rejects(r.load(), /WebGL/);
  await assert.rejects(r.load(), /WebGL/);
  r.dispose();
  assert.deepEqual(attempted, ['webgl2', 'webgl', 'webgl2', 'webgl']);
  assert.equal(hasCachedCanvasTexture(surface), false);
  assert.equal(Ticker.system.count, before);
});

void test('a WebGL1 context without vertex arrays is returned exactly once when the failed player closes', async () => {
  const surface = document.createElement('canvas');
  const gl = driver(new LegacyContext());
  Object.assign(surface, {
    getContext: (name: string) => (name === 'webgl' ? gl : null),
  });
  const r = new GameRenderer(surface, 1);
  const before = Ticker.system.count;
  await assert.rejects(r.load(), /vertex array/i);
  await assert.rejects(r.load(), /vertex array/i);
  assert.equal(gl.lost, 0, 'a retry still shares the same canvas');
  r.dispose();
  r.dispose();
  assert.equal(gl.lost, 1);
  assert.equal(hasCachedCanvasTexture(surface), false);
  assert.equal(Ticker.system.count, before);
});

void test('resource collection schedules no ticker during a break', async () => {
  const before = Ticker.system.count;
  const renderer = new WebGLRenderer();
  await renderer.init({
    canvas: document.createElement('canvas'),
    skipExtensionImports: true,
  });
  try {
    assert.equal(renderer.gc.enabled, true);
    assert.equal(Ticker.system.count, before);
  } finally {
    renderer.destroy();
  }
});
