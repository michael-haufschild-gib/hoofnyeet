import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh } from 'pixi.js';
import { GameRenderer } from '../lib/game/renderer';
import { worldById } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { paintBackdrop } from '../lib/game/renderer/camera-stage';
import { assertStage, theatre } from './renderer-theatre';
import { shoe } from '../lib/game/renderer/visitors';

void test('retrying after the final weather shader fails keeps one context and one cast without leaking previous textures', async (t) => {
  const { session, files, r, init, destroy, generated, fail } = theatre(t);
  const initial = r.playerMarker;
  fail('weather');
  await assert.rejects(
    session.prepareRenderer(),
    /Weather shader setup failed/,
  );
  const stale = generated.slice();
  assert.equal(r.ready, false);
  r.reset();
  fail('');
  const next = await session.prepareRenderer();
  await next.prepareLevel('farm', 'buttercup');
  assert.equal(next, r);
  assert.equal(next.pony.parent, next.actors);
  assert.equal(next.actors.parent, next.world);
  assertStage(next);
  const result = {
    rings: next.ringSprites.length,
    hazards: next.courseProps.length,
    oldGPU: stale.filter((texture) => !texture.destroyed).length,
    staleMarker: !initial.destroyed,
  };
  assert.equal(init.mock.callCount(), 1);
  assert.equal(destroy.mock.callCount(), 0);
  next.dispose();
  assert.deepEqual(result, {
    rings: 3,
    hazards: 12,
    oldGPU: 0,
    staleMarker: false,
  });
  assert.equal(generated.filter((texture) => !texture.destroyed).length, 0);
  assert.equal(files.releases.closed, files.releases.read);
  assert.equal(destroy.mock.callCount(), 1);
});

void test('an abandoned assembly after multiple failures drops generated textures without losing a shared artwork source', async (t) => {
  const { r, fail, generated, files, destroy } = theatre(t);
  const other = new GameRenderer(document.createElement('canvas'), 1);
  const borrowed = await other.artwork.load('/arcade/weather.webp');
  const subscribers = borrowed.source.listenerCount('resize');
  fail('weather');
  await assert.rejects(r.load(), /Weather shader/);
  fail('sky');
  await assert.rejects(r.load(), /Sky shader/);
  r.dispose();
  r.dispose();
  assert.equal(destroy.mock.callCount(), 1);
  assert.equal(borrowed.destroyed, false);
  assert.equal(borrowed.source.listenerCount('resize'), subscribers);
  other.dispose();
  assert.equal(borrowed.destroyed, true);
  assert.equal(files.releases.closed, files.releases.read);
  assert.equal(generated.filter((texture) => !texture.destroyed).length, 0);
});

void test('simultaneous direct loads share the scene assembly as well as native WebGL initialisation', async (t) => {
  const { r, init, files } = theatre(t);
  await Promise.all([r.load(), r.load()]);
  assertStage(r);
  r.dispose();
  assert.equal(init.mock.callCount(), 1);
  assert.equal(files.requests(), 1);
});

void test('context loss during generated texture creation cannot mark a blank scene ready before recovery', async (t) => {
  const { r, fail, restore, generated, files } = theatre(t);
  const sheet = await r.artwork.load('/arcade/weather.webp');
  const listeners = sheet.source.listenerCount('change');
  fail('lose');
  await assert.rejects(r.load(), /picture interrupted/i);
  assert.equal(r.ready, false);
  const stale = generated.slice();
  await assert.rejects(r.load(), /picture interrupted/i);
  assert.equal(files.requests(), 1);
  assert.equal(generated.length, stale.length);
  assert.equal(sheet.source.listenerCount('change'), listeners);
  restore();
  fail('');
  await r.load();
  assertStage(r);
  assert.equal(stale.filter((art) => !art.destroyed).length, 0);
  r.dispose();
});

void test('weather shader warmup failure leaves the cast intact and a restored context can prepare it again', async (t) => {
  const { r, fail, restore, resets } = theatre(t);
  await r.load();
  const clouds = r.scene.getChildByLabel('weather');
  if (!clouds) assert.fail('No weather layer');
  const initial = clouds.children.slice();
  const inspector = clouds.getChildByLabel('weather-inspector');
  if (!(inspector instanceof Mesh)) assert.fail('Inspector missing');
  inspector.position.set(245, 410);
  inspector.scale.set(125, 151);
  const shader = inspector.shader;
  const stage = () => [
    clouds.visible,
    inspector.alpha,
    inspector.x,
    inspector.y,
    inspector.width,
    inspector.height,
    r.impactEffects.lens.filter.enabled,
  ];
  const picture = stage();
  fail('warm');
  await assert.rejects(
    r.prepareLevel('farm', 'buttercup'),
    /Cloud warmup failed/,
  );
  assert.equal(r.ready, true);
  fail('');
  await r.prepareLevel('farm', 'buttercup');
  fail('warm');
  await r.prepareLevel('farm', 'buttercup');
  const beforeProbe = r.scene.children.slice();
  const proof = r.weather?.firstPaint(r.scene);
  if (!proof) assert.fail('Missing first draw');
  assert.equal(
    r.scene.children[0] === proof.sky,
    true,
    'sky before the course',
  );
  assert.equal(
    r.scene.children.at(-1) === proof.ground,
    true,
    'wet lane after the course',
  );
  assert.ok(
    proof.ground.alpha > 0 && proof.ground.alpha < 0.5 / 255,
    'transparent in the drawing buffer',
  );
  const ray = clouds.getChildByLabel('plasma', true);
  if (!(ray instanceof Mesh)) assert.fail('Alien beam missing');
  assert.equal(proof.sky.children.length, 7);
  assert.equal(
    proof.sky.children.filter(
      (child) =>
        child instanceof Mesh && child.shader === r.cast.opera?.singer.shader,
    ).length,
    1,
  );
  assert.equal(
    proof.sky.children.filter(
      (child) => child instanceof Mesh && child.shader === ray.shader,
    ).length,
    1,
  );
  assert.equal(proof.ground.children.length, 1);
  assert.ok(
    [...proof.sky.children, ...proof.ground.children].every(
      (mesh) => mesh instanceof Mesh && mesh.geometry === inspector.geometry,
    ),
  );
  assert.equal(r.weather?.firstPaint(r.scene), undefined);
  proof.destroy();
  assert.deepEqual(r.scene.children, beforeProbe);
  assert.equal(inspector.geometry.getBuffer('aPosition').destroyed, false);
  const before = resets();
  restore();
  assert.equal(resets(), before + 1);
  await assert.rejects(
    r.prepareLevel('farm', 'buttercup'),
    /Cloud warmup failed/,
  );
  assert.deepEqual(clouds.children, initial);
  assert.deepEqual(stage(), picture);
  assert.equal(inspector.shader, shader);
  assert.equal(shader?.resources.uPortraits, r.textures.barometer?.source);
  assertStage(r);
  r.dispose();
});

void test('a failed comic shader cannot orphan generated debris before the owner exists', async (t) => {
  const { r, fail, generated } = theatre(t);
  fail('comic');
  await assert.rejects(r.load(), /Comic burst failed/);
  r.dispose();
  assert.equal(generated.filter((texture) => !texture.destroyed).length, 0);
});

void test('a failed shader bind cannot fool Pixi into skipping compilation on the next attempt', async (t) => {
  const { r, fail, programs } = theatre(t);
  await r.load();
  fail('bind');
  await assert.rejects(
    r.prepareLevel('farm', 'buttercup'),
    /Fold shader link failed/,
  );
  fail('');
  await r.prepareLevel('farm', 'buttercup');
  assert.equal(programs(), 1);
  r.dispose();
});

void test('losing the context while warming a course cannot report success before graphics are rebuilt', async (t) => {
  const { r, fail, restore } = theatre(t);
  await r.load();
  const progress: number[] = [];
  fail('storm-loss');
  await assert.rejects(
    r.prepareLevel('farm', 'buttercup', (p) => progress.push(p)),
    /picture interrupted/i,
  );
  assert.equal(progress.includes(1), false);
  fail('');
  restore();
  await r.prepareLevel('farm', 'buttercup', (p) => progress.push(p));
  assert.equal(progress.at(-1), 1);
  r.dispose();
});

void test('retry mounts the world after a partially attached stage without requesting a second WebGL context', async (t) => {
  const { r, init } = theatre(t);
  t.mock.method(
    r.world,
    'addChild',
    () => {
      throw new Error('World attachment failed');
    },
    { times: 1 },
  );
  await assert.rejects(r.load(), /World attachment failed/);
  await r.load();
  assert.equal(r.world.parent, r.scene);
  assert.equal(r.actors.parent, r.world);
  assertStage(r);
  assert.equal(init.mock.callCount(), 1);
  r.dispose();
});

void test('a cold GPU can finish the first uploads while the loader still handles input', async (t) => {
  const { r } = theatre(t);
  const gl = 'gl' in r.app.renderer && r.app.renderer.gl;
  if (!gl) assert.fail('A WebGL renderer is required');
  let progress = 0;
  const calls: string[] = [];
  const fence = {};
  Object.assign(gl, {
    SYNC_GPU_COMMANDS_COMPLETE: 7,
    TIMEOUT_EXPIRED: 8,
    fenceSync(condition: number, flags: number) {
      assert.equal(condition, 7);
      assert.equal(flags, 0);
      calls.push('insert');
      return fence;
    },
    flush() {
      calls.push('flush');
    },
    clientWaitSync(token: unknown, flags: number, duration: number) {
      assert.equal(token, fence);
      assert.equal(flags, 0);
      assert.equal(duration, 0);
      assert.ok(progress < 1);
      calls.push('poll');
      return calls.length === 3 ? 8 : 9;
    },
    deleteSync(token: unknown) {
      assert.equal(token, fence);
      calls.push('release');
    },
  });
  await r.load();
  await r.prepareLevel('farm', 'buttercup', (fraction) => {
    progress = fraction;
  });
  assert.equal(progress, 1);
  await r.prepareLevel('farm', 'buttercup');
  assert.deepEqual(calls, ['insert', 'flush', 'poll', 'poll', 'release']);
  r.dispose();
});

void test('a cold launch fetches the cast and selected boot together without waiting for Farm on the Moon', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  session.preparation = { world: 'moon', progress: 0, failed: false };
  const release = Promise.withResolvers<void>();
  const cast = Promise.withResolvers<void>();
  const paths: string[] = [];
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', async (path: string) => {
    paths.push(path);
    if (path === '/arcade/weather.webp') cast.resolve();
    if (
      path === '/art/sprites/astronaut-helmet.webp' ||
      path === '/arcade/weather.webp'
    )
      await release.promise;
    return load(path);
  });
  const preparing = session.prepareRenderer();
  await Promise.race([cast.promise, preparing]);
  const requested = paths.slice();
  release.resolve();
  await preparing;
  assert.equal(requested.includes('/art/sprites/astronaut-helmet.webp'), true);
  assert.deepEqual(
    requested.filter((path) => path.startsWith('/arcade/stomp-')),
    [shoe('moon')],
  );
  await r.prepareLevel('moon', 'buttercup');
  assert.equal(paths.includes(worldById('farm').art), false);
  assert.equal(paths.filter((p) => p === worldById('moon').art).length, 1);
  const moon = r.backgrounds.get('moon');
  if (!moon) assert.fail('Moon picture missing');
  const state = createGame();
  state.world = 'moon';
  paintBackdrop(r, state, 0, false);
  assert.equal(r.bgSprites[0].texture, moon);
  state.world = 'candy';
  paintBackdrop(r, state, 0, false);
  assert.equal(
    r.bgSprites[0].texture,
    moon,
    'keep the last print while the next loads',
  );
  await r.prepareLevel('candy', 'buttercup');
  paintBackdrop(r, state, 0, false);
  assert.equal(r.bgSprites[0].texture, r.backgrounds.get('candy'));
  assert.equal(
    paths.filter((path) => path === shoe('moon')).length,
    shoe('moon') === shoe('candy') ? 2 : 1,
  );
});

void test('a failed boot does not poison a simultaneous wardrobe preview', async (t) => {
  const { r, session } = theatre(t);
  t.after(() => r.dispose());
  session.preparation = { world: 'candy', progress: 0, failed: false };
  const boot = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const load = r.artwork.load.bind(r.artwork);
  t.mock.method(r.artwork, 'load', async (path: string) => {
    if (path === shoe('candy')) {
      boot.resolve();
      await release.promise;
      throw new Error('Missing shoe');
    }
    return load(path);
  });
  const pending = session.prepareRenderer();
  await Promise.race([boot.promise, pending]);
  session.preparation = null;
  const preview = session.prepareRenderer();
  release.resolve();
  await assert.rejects(pending, /Missing shoe/);
  assert.equal((await preview).ready, true);
});
