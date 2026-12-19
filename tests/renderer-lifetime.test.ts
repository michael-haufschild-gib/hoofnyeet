import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BindGroup,
  GCManagedHash,
  hasCachedCanvasTexture,
  TexturePool,
  TextureSource,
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

async function stage() {
  const renderer = new WebGLRenderer();
  await renderer.init({
    canvas: document.createElement('canvas'),
    skipExtensionImports: true,
  });
  return renderer;
}

void test('restoring and retiring one stage leave only the live uploads subscribed', async () => {
  const live = await stage();
  const peer = await stage();
  const source = new TextureSource({ width: 16, height: 16 });
  const calls: string[] = [];
  source.on('unload', () => calls.push('persistent'));
  source.once('unload', () => calls.push('once'));
  const pixels = live.texture.getGlSource(source);
  const before = source.listeners('unload');
  try {
    peer.texture.getGlSource(source);
    const shared = source.listeners('unload');
    for (let i = 0; i < 2; i++) {
      peer.runners.contextChange.emit(peer.gl);
      peer.texture.getGlSource(source);
      assert.deepEqual(source.listeners('unload'), shared);
    }
  } finally {
    peer.destroy();
  }
  try {
    assert.deepEqual(source.listeners('unload'), before);
    assert.deepEqual(Object.keys(source._gpuData), [String(live.uid)]);
    assert.equal(live.texture.getGlSource(source), pixels);
    assert.deepEqual(calls, []);
    source.unload();
    assert.deepEqual(calls, ['persistent', 'once']);
    assert.notEqual(live.texture.getGlSource(source), pixels);
    source.destroy();
    assert.deepEqual(calls, ['persistent', 'once', 'persistent']);
  } finally {
    live.destroy();
  }
});

void test('an interrupted upload can release its subscription before allocating pixels', async () => {
  const renderer = await stage();
  const hash = new GCManagedHash<TextureSource>({
    renderer,
    type: 'resource',
    name: 'test',
  });
  const source = new TextureSource();
  const untouched = source.listeners('unload');
  try {
    hash.add(source);
    hash.removeAll(true);
    assert.deepEqual(source.listeners('unload'), untouched);
    assert.equal(hash.add(source), true);
    source.unload();
    assert.equal(hash.add(source), true);
  } finally {
    hash.destroy();
    renderer.destroy();
  }
  assert.deepEqual(source.listeners('unload'), untouched);
  source.destroy();
});

void test('source unload can retire a reader during delivery and still release the other upload', async () => {
  const live = await stage();
  const peer = await stage();
  const source = new TextureSource();
  source.once('unload', () => peer.destroy());
  peer.texture.getGlSource(source);
  const pixels = live.texture.getGlSource(source);
  try {
    source.unload();
    assert.equal(source.listenerCount('unload'), 0);
    assert.notEqual(live.texture.getGlSource(source), pixels);
  } finally {
    source.destroy();
    live.destroy();
  }
});

void test('filter slot replacement releases its last claim while other slots and stages still receive changes', () => {
  const source = new TextureSource();
  const other = new TextureSource();
  const live = new BindGroup({ source });
  const active = source.listeners('change');
  const peer = new BindGroup({ first: source, second: source });
  try {
    peer.setResource(other, 0);
    peer._updateKey();
    const shared = peer._key;
    source.resize(2, 2);
    assert.notEqual(peer._key, shared);
    peer.setResource(other, 1);
    assert.deepEqual(source.listeners('change'), active);
    const before = live._key;
    source.resize(3, 3);
    assert.notEqual(live._key, before);
  } finally {
    peer.destroy();
    live.destroy();
  }
  assert.equal(other.listenerCount('change'), 0);
  assert.equal(source.listenerCount('change'), 0);
  source.destroy();
  other.destroy();
});

void test('a borrowed filter target forgets each retired renderer and keeps the active game and other listeners', async () => {
  const texture = TexturePool.getOptimalTexture(16, 16, 1, false);
  const { source } = texture;
  const live = await stage();
  live.renderTarget.bind(texture);
  const other = () => assert.fail('a peer destroyed the live filter');
  source.once('destroy', other);
  const before = source.listeners('destroy');
  const uploads = source.listeners('unload');
  for (let i = 0; i < 2; i++) {
    const peer = await stage();
    peer.renderTarget.bind(texture);
    assert.equal(source.listenerCount('destroy'), before.length + 1);
    const gl = peer.gl;
    peer.destroy();
    assert.equal(gl.isContextLost(), true);
    assert.deepEqual(source.listeners('destroy'), before);
    assert.deepEqual(source.listeners('unload'), uploads);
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
