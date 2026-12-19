import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { Plugin, ResolvedConfig } from 'vite';

// Pin both halves of the wasm-bindgen contract. On a Rapier or Binaryen
// upgrade, recheck the feature probe and compare fixed-step contacts first.
const INPUT =
  '9cc0885ce9d3dfb96ef9e95db2c8fdfb355ee8d3c4e5229081605f57cb3c1dbd';
const DEV_MVP =
  'bb8bf4b50d882801d9809a26eb31b1112f8305a14089c6939dc109edd8fdb1a2';
const WRAPPER =
  'c56067b3b95b3219564dc65dde69b99b3b8f40e5fc3e406bd746c9d7cca51002';
const GAME_NATIVE =
  '907d66efa7461ec120bb51b5c9112f4d23d99183a81f845eeaff694b8e0476c4';
const GAME_MVP =
  '841d6e8948773cb26cc56ac089705c56c8c1b03462e8b6c0eff311bca78172ab';
const PACKAGE = '@dimforge/rapier2d-compat';
const BINARY = 'rapier_wasm2d_bg.wasm';
const INLINE =
  /module_or_path:[\w$]+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/g;

// Keep wasm-bindgen's own streaming loader and buffer fallback. Put the
// deadline *before* its write to the process-wide exports object. Racing
// only init() would let an older, slower compiler swap out an active world.
const DOWNLOAD =
  /\("string"==typeof ([\w$]+)\|\|"function"==typeof Request&&[^;]*?=fetch\(\1\)\);(const\{instance:[\w$]+,module:[\w$]+\}=await )(async function\([\w$,]+\)\{if\("function"==typeof Response&&[\s\S]*?\})\(await \1,([\w$]+)\);/g;

function guardPhysics(source: string) {
  const [network, duplicate] = source.matchAll(DOWNLOAD);
  if (!network || duplicate)
    throw new Error('Rapier network loader changed. Recheck cancellation.');
  const [block, url, assignment, compile, imports] = network;
  return source.replace(
    block,
    () =>
      assignment +
      'loadRapierWasm(' +
      url +
      ',' +
      compile +
      ',' +
      imports +
      ');',
  );
}

// A first course shares its connection with every drawing and recording.
// Guard against 20 seconds of inactivity. Drain the second reader as data
// arrives, so the compiler gets the original response and its code cache.
const BOUNDED_WASM = `
async function monitorWasm(response, progress) {
  if (!response.ok || !response.body) return;
  const reader = response.clone().body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    if (value.byteLength) progress();
  }
}
async function loadRapierWasm(url, compile, imports) {
  const request = new AbortController();
  let timer, progress;
  const timeout = new Promise((_, reject) => {
    const expire = () => reject(new Error('Collision engine timed out. Try again.'));
    progress = () => {
      if (request.signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(expire, 20000);
    };
    progress();
  });
  try {
    const pending = fetch(url, { signal: request.signal }).then(async response => {
      if (request.signal.aborted) throw new Error('Physics request expired.');
      const [, result] = await Promise.all([
        monitorWasm(response, progress),
        compile(response, imports),
      ]);
      return result;
    });
    return await Promise.race([timeout, pending]);
  } catch (error) {
    request.abort();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}`;

// Validate one tiny module without instantiating it or reserving linear
// memory. Safari 14 only implements a subset of these operations.
const PROBE = [
  [0, 97, 115, 109, 1, 0, 0, 0], // Wasm v1
  [1, 4, 1, 96, 0, 0, 3, 2, 1, 0], // One function of type () -> ()
  [5, 3, 1, 0, 1, 10, 32, 1, 30, 0], // Memory and code
  [65, 0, 65, 0, 65, 0, 252, 11, 0], // memory.fill
  [65, 0, 65, 0, 65, 0, 252, 10, 0, 0], // memory.copy
  [67, 0, 0, 0, 0, 252, 0, 192, 26, 11], // i32.trunc_sat_f32_s and i32.extend8_s
].flat();

function digest(data: Uint8Array | string) {
  return createHash('sha256').update(data).digest('hex');
}

// Guard all six methods on World, SerializationPipeline and the raw
// bindings. Reject even indirect calls before they allocate native values.
function gameWrapper(source: string) {
  const methods =
    /\b((?:takeSnapshot|restoreSnapshot|(?:de)?serializeAll)\([\w$,]*\))\{[^{}]*\}/g;
  if (digest(source) !== WRAPPER || source.match(methods)?.length !== 6)
    throw new Error('Rapier wrapper changed. Recheck world serialization.');
  return source.replace(
    methods,
    '$1{throw new Error("Rapier snapshots require the full engine.")}',
  );
}

// Keep the compiler out of the client and out of Vite's long-lived heap.
// Rename a verified temporary file so two dev servers can share this cache.
async function cachedAsset(asset: string, expected: string, args: string[]) {
  const dir = dirname(asset);
  if (existsSync(asset) && digest(await readFile(asset)) === expected)
    return asset;
  await mkdir(dir, { recursive: true });
  const temp = join(dir, randomUUID() + '.wasm');
  try {
    await promisify(execFile)(process.execPath, [...args, temp]);
    if (digest(await readFile(temp)) !== expected)
      throw new Error(
        'Unexpected Rapier WebAssembly output. Check the Binaryen version.',
      );
    await rename(temp, asset);
    return asset;
  } finally {
    await rm(temp, { force: true });
  }
}

async function engines(input: string, cacheDir: string, game: boolean) {
  const dir = join(cacheDir, 'rapier', game ? 'game' : '');
  const native = game
    ? await cachedAsset(join(dir, BINARY), GAME_NATIVE, [
        fileURLToPath(new URL('./rapier-game.mjs', import.meta.url)),
        input,
      ])
    : input;
  const legacy = await cachedAsset(
    join(dir, 'rapier-mvp.wasm'),
    game ? GAME_MVP : DEV_MVP,
    [
      fileURLToPath(import.meta.resolve('binaryen/bin/wasm-opt')),
      native,
      '--mvp-features',
      '--enable-bulk-memory',
      '--enable-nontrapping-float-to-int',
      '--enable-sign-ext',
      '--llvm-memory-copy-fill-lowering',
      '--llvm-nontrapping-fptoint-lowering',
      '--signext-lowering',
      '-o',
    ],
  );
  return { native, legacy };
}

function urlImport(name: string, file: string, asset: string) {
  const path = relative(dirname(file), asset).replaceAll('\\', '/');
  const specifier = path.startsWith('.') ? path : './' + path;
  return 'import ' + name + ' from ' + JSON.stringify(specifier + '?url') + ';';
}

/**
 * Give Rapier's existing async loader one hashed Vite URL at init time.
 * Its normal streaming and ArrayBuffer paths stay intact. Network and
 * initialization errors propagate without downloading the other engine.
 */
export function rapierWasm() {
  let cacheDir: string;
  let game = false;
  return {
    name: 'hoof-rapier-wasm',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { exclude: [PACKAGE] } }),
    configResolved: (config: Pick<ResolvedConfig, 'cacheDir' | 'command'>) => {
      cacheDir = config.cacheDir;
      game = config.command === 'build';
    },
    transform: async (source: string, id: string) => {
      const file = id.replace(/\?.*$/, '').replaceAll('\\', '/');
      if (
        game &&
        /\/lib\/game\/.*\.tsx?$/.test(file) &&
        /\b(?:takeSnapshot|restoreSnapshot|(?:de)?serializeAll)\s*\(|\.[sS]erializationPipeline\b/.test(
          source,
        )
      )
        throw new Error(
          'Rapier snapshots require the full engine. Check ' + file,
        );
      if (!file.endsWith('/' + PACKAGE + '/dist/rapier.mjs')) return;
      const input = join(dirname(file), BINARY);
      const bytes = await readFile(input);
      const [init, extra] = source.matchAll(INLINE);
      if (
        !init ||
        extra ||
        init[1] !== bytes.toString('base64') ||
        digest(bytes) !== INPUT
      )
        throw new Error(
          'Rapier loader or WebAssembly changed. Recheck browser compatibility.',
        );
      const wrapper = guardPhysics(game ? gameWrapper(source) : source);
      const { native, legacy } = await engines(input, cacheDir, game);
      const probe =
        'WebAssembly.validate(new Uint8Array(' + JSON.stringify(PROBE) + '))';
      const select =
        'module_or_path:' + probe + '?rapierWasmNative:rapierWasmMvp';
      const code = [
        urlImport('rapierWasmNative', file, native),
        urlImport('rapierWasmMvp', file, legacy),
        BOUNDED_WASM,
        wrapper.replace(init[0], select),
      ].join('\n');
      return { code, map: null };
    },
  } satisfies Plugin;
}
