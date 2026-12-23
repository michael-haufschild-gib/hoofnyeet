import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  Graphics,
  type Container,
  type GenerateTextureOptions,
  type GlProgram,
} from 'pixi.js';
import { PLATES } from '../lib/game/effects/gear/plates';
import { Playhead } from '../lib/game/playback/player';
import { createTimeline } from '../lib/game/playback/timeline';
import { hasLandingDisplay } from '../lib/game/renderer/display-pipelines';
import { restorePicture } from '../lib/game/session/session-input';
import { theatre } from './renderer-theatre';

const COMPLETION = 0x91b1;

function coldStart(t: TestContext, extension = true) {
  const { r, resets } = theatre(t);
  t.after(() => r.dispose());
  const renderer = r.app.renderer;
  if (!('gl' in renderer)) assert.fail('Expected WebGL');
  const pending = new Map<number, { webGLProgram: object }>();
  const programs = new Set<string>();
  const first = Promise.withResolvers<void>();
  const launch = new AbortController();
  const driver = { pending: true, broken: false, lost: false, stale: false };
  let probes = 0;
  const slow = {};
  Object.assign(renderer.shader, {
    _linking: pending,
    precompile(program: GlProgram) {
      if (pending.has(program._key)) return;
      if (!program.fragment) assert.fail('Expected a native fragment program');
      programs.add(program.fragment);
      const webGLProgram = pending.size === 0 ? slow : {};
      pending.set(program._key, { webGLProgram });
    },
  });
  Object.assign(renderer.gl, {
    getExtension(name: string) {
      assert.equal(name, 'KHR_parallel_shader_compile');
      return extension ? { COMPLETION_STATUS_KHR: COMPLETION } : null;
    },
    isContextLost: () => driver.lost,
    getProgramParameter(program: object, name: number) {
      assert.equal(name, COMPLETION);
      ++probes;
      if (program !== slow) return true;
      first.resolve();
      return !driver.pending;
    },
    flush() {},
  });
  const render = t.mock.fn(() => {
    if (driver.broken) throw new Error('Driver rejected the display pass');
    driver.stale = driver.pending;
  });
  Object.assign(renderer, {
    render,
    context: { extensions: {}, webGLVersion: extension ? 2 : 1 },
  });
  return {
    r,
    start: () => r.load('farm', launch.signal),
    launch,
    driver,
    first: first.promise,
    checks: () => probes,
    programs,
    draws: () => render.mock.callCount(),
    resets,
  };
}

void test('a queued display link leaves the loading gesture free until the real draw succeeds', async (t) => {
  const now = coldStart(t);
  const loading = now.start();
  await now.first;
  assert.equal(now.r.ready, false);
  assert.equal(now.draws(), 0);
  assert.equal(now.checks(), 1, 'stop at the first unfinished link');
  now.driver.pending = false;
  await loading;
  assert.ok(now.programs.size > 1);
  assert.equal(now.checks(), now.programs.size + 1);
  assert.equal(now.draws(), 1);
  assert.equal(now.driver.stale, false);
  assert.equal(now.r.ready, true);
});

void test('Back cancels the hidden pass while the shared artwork finishes', async (t) => {
  const now = coldStart(t);
  const loading = now.start();
  await now.first;
  now.launch.abort();
  await loading;
  assert.equal(now.draws(), 0);
  assert.equal(now.r.ready, true);
});

for (const comfort of ['normal', 'gentle', 'reduced']) {
  void test(`cold ${comfort} shader requests only include the selected ability and visible crash plates`, async (t) => {
    const now = coldStart(t);
    now.r.gentle = comfort === 'gentle';
    now.r.reduced = comfort === 'reduced';
    now.driver.pending = false;
    await now.r.load('radio', now.launch.signal, { ability: 'carbon' });
    const queued = Array.from(now.programs).join('\n');
    assert.match(queued, /uniform vec4 uBurn/);
    assert.equal(queued.includes('uniform vec4 uMeal'), !now.r.gentle);
    assert.equal(queued.includes(PLATES.carbon), !now.r.reduced);
    assert.equal(queued.includes(PLATES.frog), false);
  });
}

void test('a context lost during compilation cannot report a ready stage', async (t) => {
  const now = coldStart(t);
  const loading = now.start();
  await now.first;
  now.driver.lost = true;
  await assert.rejects(loading, /Picture interrupted/);
  assert.equal(now.draws(), 0);
  assert.equal(now.r.ready, false);
});

void test('a context restored while course art is pending cannot inherit the first display pass', async (t) => {
  const { r, start } = coldStart(t, false);
  const { renderer } = r.app;
  if (!('gl' in renderer)) assert.fail('Expected WebGL');
  const display = Promise.withResolvers<void>();
  const fonts = Promise.withResolvers<FontFace[]>();
  t.mock.method(renderer.gl, 'flush', () => display.resolve());
  t.mock.method(document.fonts, 'load', () => fonts.promise);
  const loading = start();
  await display.promise;
  assert.equal(r.ready, false);
  assert.ok(hasLandingDisplay(r));
  r.restoreGraphics();
  fonts.resolve([]);
  await loading;
  assert.equal(hasLandingDisplay(r), false);
  await r.prepareLevel('farm', 'buttercup');
  assert.ok(hasLandingDisplay(r));
});

void test('link readiness still requires a successful display pass and a failed draw remains retryable', async (t) => {
  const now = coldStart(t);
  const loading = now.start();
  await now.first;
  now.driver.pending = false;
  now.driver.broken = true;
  await assert.rejects(loading, /Driver rejected/);
  assert.equal(now.r.ready, false);
  assert.equal(now.resets(), 1);
  now.driver.broken = false;
  await now.start();
  assert.equal(now.r.ready, true);
  assert.equal(now.draws(), 2);
});

void test('a driver without parallel compilation keeps the original hidden draw', async (t) => {
  const now = coldStart(t, false);
  await now.start();
  assert.equal(now.checks(), 0);
  assert.equal(now.draws(), 1);
  assert.equal(now.r.ready, true);
});

void test('a stuck completion flag eventually falls back to a checked draw', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = coldStart(t);
  const loading = now.start();
  await now.first;
  t.mock.timers.tick(1500);
  await loading;
  assert.equal(now.driver.stale, true);
  assert.equal(now.draws(), 1);
  assert.equal(now.r.ready, true);
});

void test('a missed display pass warms the head, spray and unbatched field once per context, including a retry', async (t) => {
  const { r, restore } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const renderer = r.app.renderer;
  const print = renderer.generateTexture.bind(renderer);
  const targets: Container[] = [];
  t.mock.method(
    renderer,
    'generateTexture',
    (options: GenerateTextureOptions) => {
      const { target } = options;
      if (target?.getChildByLabel('buttercup-ink')) {
        targets.push(target);
        assert.ok(target.getChildByLabel('spray-proof'));
        assert.ok(
          target.children.some(
            (child) =>
              child instanceof Graphics &&
              child.context.batchMode === 'no-batch',
          ),
        );
        if (targets.length === 1) throw new Error('Lost the landing target');
      }
      return print(options);
    },
  );
  const prepare = () => r.prepareLevel('farm', 'buttercup');
  await assert.rejects(prepare(), /Lost the landing target/);
  await prepare();
  await prepare();
  assert.equal(targets.length, 2);
  restore();
  await prepare();
  assert.equal(targets.length, 3);
  assert.ok(targets.every((target) => target.destroyed));
});

void test('recovery prepares the paused or replayed cast, skips a resting menu and keeps a failed picture blocked', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  if (!r.gearShow || !r.riot) assert.fail('Expected live effects');
  const gear = t.mock.method(r.gearShow, 'prepare');
  const lights = t.mock.method(r.riot, 'prepare');
  const recover = () => {
    session.graphicsLost = true;
    restorePicture(session);
  };
  recover();
  assert.equal(session.graphicsLost, false);
  assert.equal(lights.mock.callCount(), 0);
  session.screen = 'game';
  session.state.paused = true;
  session.state.ability = 'carbon';
  const saved = structuredClone(session.state);
  recover();
  assert.equal(session.graphicsLost, false);
  assert.equal(gear.mock.calls[0]?.arguments[1], 'carbon');
  assert.equal(lights.mock.callCount(), 1);
  session.playback = new Playhead(
    createTimeline([{ ...saved, ability: 'frog' }], []),
  );
  recover();
  assert.equal(session.graphicsLost, false);
  assert.equal(gear.mock.calls[1]?.arguments[1], 'frog');
  assert.equal(session.playback.time, 0);
  lights.mock.mockImplementation(() => {
    throw new Error('Interrupted crash links');
  });
  recover();
  assert.equal(session.graphicsLost, true);
  assert.match(session.error, /picture could not recover/i);
  assert.deepEqual(session.state, saved);
});
