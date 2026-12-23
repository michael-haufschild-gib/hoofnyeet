import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BindGroup,
  Container,
  GCManagedHash,
  hasCachedCanvasTexture,
  TexturePool,
  TextureSource,
  Ticker,
  WebGLRenderer,
  WebGPURenderer,
} from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { Lights } from '../lib/game/effects/riot/lights';
import { printTexture } from '../lib/game/effects/shaders/texture-print';
import {
  drained,
  driver,
  installDriver,
  LegacyContext,
  prints,
  webglStage as stage,
} from './support/webgl';

installDriver();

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

void test('a phone with only WebGL2 launches from its real surface without a throwaway WebGL1 context', async (t) => {
  const canvas = document.createElement('canvas');
  const renderer = new GameRenderer(canvas, 1);
  const gl = canvas.getContext('webgl2');
  const contexts: string[] = [];
  t.mock.method(
    HTMLCanvasElement.prototype,
    'getContext',
    function (this: HTMLCanvasElement, name: string) {
      if (name.startsWith('webgl'))
        contexts.push(this === canvas ? name : 'probe');
      return this === canvas && name === 'webgl2' ? gl : null;
    },
  );
  const settings = {
    canvas,
    resolution: 1,
    uploads: renderer.uploads,
  };
  await renderer.app.init(settings);
  try {
    assert.ok(renderer.app.renderer instanceof WebGLRenderer);
    assert.equal(renderer.app.renderer.context.webGLVersion, 2);
    assert.deepEqual(contexts, ['webgl2']);
  } finally {
    renderer.app.destroy();
  }
});

void test('one fallback device belongs to the arena, even when startup fails and retries', async (t) => {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { getContext: () => null });
  const r = new GameRenderer(canvas, 1);
  const first = { destroy: t.mock.fn() };
  const next = { destroy: t.mock.fn() };
  const devices = [first, next];
  const adapter = { requestDevice: t.mock.fn(async () => devices.shift()) };
  const gpu = { requestAdapter: t.mock.fn(async () => adapter) };
  const original = Object.getOwnPropertyDescriptor(navigator, 'gpu');
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: gpu });
  t.after(() => {
    if (original) Object.defineProperty(navigator, 'gpu', original);
    else Reflect.deleteProperty(navigator, 'gpu');
  });
  t.mock.method(
    WebGPURenderer.prototype,
    'init',
    async function (this: WebGPURenderer, options: { gpu?: unknown }) {
      if (devices.length) throw new Error('Device interrupted');
      Object.assign(this, { gpu: options.gpu });
    },
  );
  t.mock.method(WebGPURenderer.prototype, 'destroy', () => {});
  const settings = { canvas, resolution: 1, uploads: r.uploads };
  await assert.rejects(r.app.init(settings), /Device interrupted/);
  assert.equal(first.destroy.mock.callCount(), 1);
  await r.app.init(settings);
  assert.ok(r.app.renderer instanceof WebGPURenderer);
  assert.equal(r.app.renderer.gpu.device, next);
  assert.equal(next.destroy.mock.callCount(), 0);
  assert.equal(gpu.requestAdapter.mock.callCount(), 2);
  assert.equal(adapter.requestDevice.mock.callCount(), 2);
  r.app.destroy();
  assert.equal(next.destroy.mock.callCount(), 1);
});

// Browsers may decline a second surface when the live arena remains active.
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

void test('WebGL1 prints decline multisampling even when the main canvas requests it', async (t) => {
  const { renderer, calls } = await prints();
  renderer.context.supports.msaa = false;
  const target = new Container();
  t.after(() => {
    target.destroy();
    renderer.destroy();
  });
  for (const picture of [target, { target, antialias: true }]) {
    const print = printTexture(renderer, picture);
    try {
      assert.equal(print.source.antialias, false);
      assert.equal(renderer.view.antialias, true);
      assert.equal(calls.samples, 0);
      assert.equal(calls.blits, 0);
    } finally {
      print.destroy(true);
    }
  }
  assert.equal(calls.retired, 2);
});

void test('a cached 2x terrain print retains its resolved pixels without a second blit or texture', async (t) => {
  const { renderer, generated, calls } = await prints(
    'aPosition',
    'aUV',
    'aColor',
    'aTextureIdAndRound',
  );
  const r = new GameRenderer(renderer.canvas, 2);
  Object.assign(r.app, { renderer });
  t.after(() => {
    r.terrainTextures.dispose();
    r.dispose();
    renderer.destroy();
  });
  const surface = r.terrainTexture('farm');
  assert.deepEqual(
    [surface.source.pixelWidth, surface.source.pixelHeight],
    [2048, 720],
  );
  assert.deepEqual(calls, { ...drained, blits: 1, retired: 0 });
  assert.equal(generated.length, 1);
  assert.equal(surface, generated[0]);
  assert.equal(surface.source.antialias, false);
  assert.equal(surface.source.destroyed, false);
  assert.equal(r.terrainTexture('farm'), surface);
  r.terrainTextures.dispose();
  assert.equal(calls.retired, 1);
});

void test('a shader draw failure releases the hidden target and both framebuffers before retry', async (t) => {
  const { renderer, generated, calls } = await prints('aPosition', 'aUV');
  const lights = new Lights();
  t.after(() => {
    lights.dispose();
    renderer.destroy();
  });
  const draw = renderer.encoder.draw.bind(renderer.encoder);
  let n = 0;
  t.mock.method(renderer.encoder, 'draw', (arg: Parameters<typeof draw>[0]) => {
    if (++n === 6) throw Error('Interrupted print');
    return draw(arg);
  });
  assert.throws(() => lights.prepare(renderer), /Interrupted print/);
  assert.deepEqual(calls, { ...drained, blits: 0, retired: 1 });
  assert.equal(generated[0]?.destroyed, true);
  renderer.resetState();
  lights.prepare(renderer);
  lights.prepare(renderer);
  assert.equal(n, 20);
  assert.equal(generated.length, 2);
  assert.deepEqual(calls, { ...drained, blits: 1, retired: 2 });
});
