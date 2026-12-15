import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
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
  plugin.configResolved({ cacheDir });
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
  await t.test(
    'a stalled fetch or compiler releases the retry without a late engine swap',
    async (ctx) => {
      const physics = await import(pathToFileURL(script).href + '?stalled');
      const bytes = Uint8Array.from(
        await readFile(join(dirname(entry), 'rapier_wasm2d_bg.wasm')),
      );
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
      }
      assert.equal(checks.mock.callCount(), 1);
      const expected =
        scenario === 'legacy'
          ? join(cacheDir, 'rapier', 'rapier-mvp.wasm')
          : join(dirname(entry), 'rapier_wasm2d_bg.wasm');
      assert.deepEqual(requested, [expected]);
    });
  }
});
