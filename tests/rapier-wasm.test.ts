import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rapierWasm } from '../scripts/vite/rapier-wasm';

const entry = fileURLToPath(import.meta.resolve('@dimforge/rapier2d-compat'));

// Resolve just the two ?url imports to local fixture URLs. The code under
// test is the actual transformed Rapier wrapper and its wasm-bindgen loader.
function fixture(code: string) {
  return code.replace(
    /^import (\w+) from "([^"]+)\?url";$/gm,
    (_line, name: string, path: string) => {
      const url = pathToFileURL(resolve(dirname(entry), path)).href;
      return 'const ' + name + '=' + JSON.stringify(url) + ';';
    },
  );
}

void test('Rapier requests one compatible engine and propagates loader failures', async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'hoof-physics-'));
  t.after(() => rm(cacheDir, { recursive: true, force: true }));
  const plugin = rapierWasm();
  plugin.configResolved({ cacheDir, command: 'serve' });
  assert.deepEqual(plugin.config().optimizeDeps.exclude, [
    '@dimforge/rapier2d-compat',
  ]);
  assert.equal(await plugin.transform('', '/unrelated/rapier.mjs'), undefined);
  const source = await readFile(entry, 'utf8');
  await assert.rejects(
    plugin.transform(source.replaceAll('module_or_path:', 'other:'), entry),
    /Rapier loader/,
  );
  await assert.rejects(
    plugin.transform(source.replace('fetch(', 'otherFetch('), entry),
    /network loader changed/,
  );
  await mkdir(join(cacheDir, 'rapier'));
  await writeFile(join(cacheDir, 'rapier', 'rapier-mvp.wasm'), 'stale');
  const result = await plugin.transform(source, entry + '?v=1');
  assert.ok(
    result && result.code.length < source.length / 4,
    'inline engine removed',
  );
  assert.equal(result.code.match(/\.wasm\?url/g)?.length, 2);
  const warm = await plugin.transform(source, entry.replaceAll('/', '\\'));
  assert.ok(
    warm?.code === result.code,
    'stable cache and normalized Windows paths',
  );

  const script = join(cacheDir, 'fixture.mjs');
  await writeFile(script, fixture(result.code));
  const native = join(dirname(entry), 'rapier_wasm2d_bg.wasm');
  const legacy = join(cacheDir, 'rapier', 'rapier-mvp.wasm');
  const original = await exercise(t, script, native, legacy, false);

  await t.test(
    'the game omits only world serialization and keeps fixed-step contacts',
    async (ctx) => {
      const build = rapierWasm();
      build.configResolved({ cacheDir, command: 'build' });
      assert.equal(
        await plugin.transform(
          'world.takeSnapshot()',
          '/src/lib/game/crash.ts',
        ),
        undefined,
      );
      await assert.rejects(
        build.transform('world.takeSnapshot()', '/src/lib/game/crash.ts'),
        /Rapier snapshots/,
      );
      await assert.rejects(
        build.transform(source.replace('takeSnapshot()', 'changed()'), entry),
        /Rapier wrapper/,
      );
      const game = join(cacheDir, 'rapier', 'game');
      const modern = join(game, 'rapier_wasm2d_bg.wasm');
      const mvp = join(game, 'rapier-mvp.wasm');
      await mkdir(game);
      await writeFile(modern, 'stale');
      await writeFile(mvp, 'stale');
      const optimized = await build.transform(source, entry);
      if (!optimized) assert.fail('Missing game wrapper');
      assert.equal(
        (await build.transform(source, entry))?.code,
        optimized.code,
      );
      assert.doesNotMatch(
        optimized.code,
        /rawserializationpipeline_(?:de)?serializeAll/,
      );
      await compareExports(native, modern);
      await compareExports(legacy, mvp);
      const file = join(cacheDir, 'game.mjs');
      await writeFile(file, fixture(optimized.code));
      assert.deepEqual(await exercise(ctx, file, modern, mvp, true), original);
      assert.equal((await plugin.transform(source, entry))?.code, result.code);
    },
  );
});

async function compareExports(original: string, optimized: string) {
  const before = Uint8Array.from(await readFile(original));
  const after = Uint8Array.from(await readFile(optimized));
  assert.ok(before.length - after.length > 200 * 1024);
  const keep = WebAssembly.Module.exports(
    new WebAssembly.Module(before),
  ).filter(
    ({ name }) => !/^rawserializationpipeline_(?:de)?serializeAll$/.test(name),
  );
  assert.deepEqual(
    WebAssembly.Module.exports(new WebAssembly.Module(after)),
    keep,
  );
}

function contacts(
  physics: typeof import('@dimforge/rapier2d-compat'),
  game: boolean,
) {
  const world = new physics.World({ x: 0, y: 11 });
  try {
    world.timestep = 1 / 120;
    const floor = world.createRigidBody(
      physics.RigidBodyDesc.fixed().setTranslation(0, 1),
    );
    world.createCollider(physics.ColliderDesc.cuboid(10, 1), floor);
    const body = world.createRigidBody(
      physics.RigidBodyDesc.dynamic().setTranslation(0, -2),
    );
    world.createCollider(
      physics.ColliderDesc.capsule(0.4, 0.5).setRestitution(0.75),
      body,
    );
    if (game) {
      assert.throws(() => world.takeSnapshot(), /Rapier snapshots/);
      assert.throws(
        () => physics.World.restoreSnapshot(new Uint8Array()),
        /Rapier snapshots/,
      );
      for (const p of [
        world.serializationPipeline,
        world.serializationPipeline.raw,
      ]) {
        for (const method of [p.serializeAll, p.deserializeAll])
          assert.throws(() => Reflect.apply(method, p, []), /Rapier snapshots/);
      }
    } else {
      const restored = physics.World.restoreSnapshot(world.takeSnapshot());
      assert.equal(restored.bodies.len(), 2);
      restored.free();
    }
    const track = Array.from({ length: 120 }, () => {
      world.step();
      return [body.translation().y, body.linvel().y] as const;
    });
    assert.ok(
      track.some(([, speed]) => speed < -1),
      'capsule must rebound',
    );
    return track;
  } finally {
    world.free();
  }
}

async function exercise(
  t: TestContext,
  script: string,
  modern: string,
  legacy: string,
  game: boolean,
) {
  const paths: ReturnType<typeof contacts>[] = [];
  await t.test(
    'a stalled fetch or compiler releases the retry without a late engine swap',
    async (ctx) => {
      const physics = await import(pathToFileURL(script).href + '?stalled');
      const bytes = Uint8Array.from(await readFile(modern));
      const stalled = Promise.withResolvers<Response>();
      const started = Promise.withResolvers<void>();
      const compilation =
        Promise.withResolvers<WebAssembly.WebAssemblyInstantiatedSource>();
      const signals: (AbortSignal | null | undefined)[] = [];
      const response = () =>
        new Response(bytes, {
          headers: { 'Content-Type': 'application/wasm' },
        });
      ctx.mock.timers.enable({ apis: ['setTimeout'] });
      ctx.mock.method(
        globalThis,
        'fetch',
        (_url: RequestInfo | URL, options?: RequestInit) => {
          signals.push(options?.signal);
          return signals.length === 1
            ? stalled.promise
            : Promise.resolve(response());
        },
      );
      const native = WebAssembly.instantiateStreaming;
      const compiler = ctx.mock.method(
        WebAssembly,
        'instantiateStreaming',
        () => {
          started.resolve();
          return compilation.promise;
        },
      );
      const attempt = (): Promise<string> =>
        physics.init().then(
          () => 'loaded',
          (failure: Error) => failure.message,
        );
      const network = attempt();
      ctx.mock.timers.tick(20_000);
      const first = await Promise.race([network, nextTurn('pending')]);
      assert.match(first, /timed out/i);
      assert.equal(signals[0]?.aborted, true);
      const engine = attempt();
      await started.promise;
      ctx.mock.timers.tick(20_000);
      const second = await Promise.race([engine, nextTurn('pending')]);
      assert.match(second, /timed out/i);
      assert.equal(signals[1]?.aborted, true);
      compiler.mock.restore();
      await physics.init();
      assert.equal(physics.version(), '0.20.0');
      assert.equal(signals.length, 3);
      // A valid but unrelated empty module would replace the live bindings
      // if the abandoned instance were allowed to commit after the retry.
      const empty = new Response(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0), {
        headers: { 'Content-Type': 'application/wasm' },
      });
      compilation.resolve(await native(empty));
      stalled.reject(new Error('Late network error'));
      await nextTurn();
      assert.equal(physics.version(), '0.20.0');
    },
  );
  await t.test(
    'a slow transfer can finish while bytes keep arriving',
    async (ctx) => {
      const physics = await import(pathToFileURL(script).href + '?stream');
      const bytes = Uint8Array.from(await readFile(modern));
      const open =
        Promise.withResolvers<ReadableStreamDefaultController<Uint8Array>>();
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          open.resolve(controller);
        },
      });
      const body = await open.promise;
      const response = new Response(stream, {
        headers: { 'Content-Type': 'application/wasm' },
      });
      ctx.mock.method(globalThis, 'fetch', async () => response);
      ctx.mock.timers.enable({ apis: ['setTimeout'] });
      const loading = physics.init().then(
        () => physics.version(),
        (failure: Error) => failure.message,
      );
      await nextTurn();
      for (const start of [0, 4, 8]) {
        ctx.mock.timers.tick(12_000);
        body.enqueue(bytes.subarray(start, start < 8 ? start + 4 : undefined));
        await nextTurn();
      }
      body.close();
      assert.equal(await loading, '0.20.0');
    },
  );
  await t.test(
    'a stalled body expires even after a valid header',
    async (ctx) => {
      const physics = await import(pathToFileURL(script).href + '?partial');
      const response = new Response(
        new ReadableStream<Uint8Array>({
          start(body) {
            body.enqueue(Uint8Array.of(0, 97, 115, 109));
          },
        }),
        { headers: { 'Content-Type': 'application/wasm' } },
      );
      let signal: AbortSignal | null | undefined;
      ctx.mock.method(
        globalThis,
        'fetch',
        async (_url: string, init: RequestInit) => {
          signal = init.signal;
          return response;
        },
      );
      ctx.mock.timers.enable({ apis: ['setTimeout'] });
      const stopped = assert.rejects(physics.init(), /timed out/i);
      await nextTurn();
      ctx.mock.timers.tick(20_000);
      await stopped;
      assert.ok(signal?.aborted);
    },
  );
  for (const scenario of ['native', 'legacy', 'offline', 'invalid']) {
    await t.test(scenario, async (ctx) => {
      if (scenario === 'legacy') {
        const streaming = WebAssembly.instantiateStreaming;
        Object.defineProperty(WebAssembly, 'instantiateStreaming', {
          value: undefined,
        });
        ctx.after(() => {
          Object.defineProperty(WebAssembly, 'instantiateStreaming', {
            value: streaming,
          });
        });
      }
      const requested: string[] = [];
      const validate = WebAssembly.validate;
      const checks = ctx.mock.method(
        WebAssembly,
        'validate',
        (bytes: BufferSource) => {
          assert.ok(validate(bytes), 'feature probe must be a valid module');
          return scenario !== 'legacy';
        },
      );
      ctx.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
        if (typeof input !== 'string') throw new Error('Expected one URL');
        requested.push(fileURLToPath(input));
        if (scenario === 'offline') throw new Error('offline');
        const bytes =
          scenario === 'invalid' ? [0] : await readFile(fileURLToPath(input));
        return new Response(Uint8Array.from(bytes), {
          headers: { 'Content-Type': 'application/wasm' },
        });
      });
      const physics = await import(pathToFileURL(script).href + '?' + scenario);
      assert.equal(requested.length, 0, 'import alone does not start physics');
      if (scenario === 'offline') {
        await assert.rejects(physics.init(), /offline/);
      } else if (scenario === 'invalid') {
        await assert.rejects(physics.init(), WebAssembly.CompileError);
      } else {
        await physics.init();
        assert.equal(physics.version(), '0.20.0');
        paths.push(contacts(physics, game));
      }
      assert.equal(checks.mock.callCount(), 1);
      const expected = scenario === 'legacy' ? legacy : modern;
      assert.deepEqual(requested, [expected]);
    });
  }
  assert.equal(paths.length, 2);
  assert.deepEqual(paths[0], paths[1]);
  return paths[0];
}
