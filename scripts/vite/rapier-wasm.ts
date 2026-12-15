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
const OUTPUT =
  'bb8bf4b50d882801d9809a26eb31b1112f8305a14089c6939dc109edd8fdb1a2';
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

const BOUNDED_WASM = `
async function loadRapierWasm(url, compile, imports) {
  const request = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Collision engine timed out. Try again.'));
      request.abort();
    }, 20000);
  });
  try {
    const pending = fetch(url, { signal: request.signal }).then(response => {
      if (request.signal.aborted) throw new Error('Physics request expired.');
      return compile(response, imports);
    });
    return await Promise.race([timeout, pending]);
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

function digest(data: Uint8Array) {
  return createHash('sha256').update(data).digest('hex');
}

// Keep the compiler out of the client and out of Vite's long-lived heap.
// Rename a verified temporary file so two dev servers can share this cache.
async function legacyAsset(input: string, cacheDir: string) {
  const dir = join(cacheDir, 'rapier');
  const asset = join(dir, 'rapier-mvp.wasm');
  if (existsSync(asset) && digest(await readFile(asset)) === OUTPUT)
    return asset;
  await mkdir(dir, { recursive: true });
  const temp = join(dir, randomUUID() + '.wasm');
  try {
    const tool = fileURLToPath(import.meta.resolve('binaryen/bin/wasm-opt'));
    await promisify(execFile)(process.execPath, [
      tool,
      input,
      '--mvp-features',
      '--enable-bulk-memory',
      '--enable-nontrapping-float-to-int',
      '--enable-sign-ext',
      '--llvm-memory-copy-fill-lowering',
      '--llvm-nontrapping-fptoint-lowering',
      '--signext-lowering',
      '-o',
      temp,
    ]);
    if (digest(await readFile(temp)) !== OUTPUT)
      throw new Error(
        'Unexpected Rapier WebAssembly output. Check the Binaryen version.',
      );
    await rename(temp, asset);
    return asset;
  } finally {
    await rm(temp, { force: true });
  }
}

/**
 * Give Rapier's existing async loader one hashed Vite URL at init time.
 * Its normal streaming and ArrayBuffer paths stay intact. Network and
 * initialization errors propagate without downloading the other engine.
 */
export function rapierWasm() {
  let cacheDir: string;
  return {
    name: 'hoof-rapier-wasm',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { exclude: [PACKAGE] } }),
    configResolved: (config: Pick<ResolvedConfig, 'cacheDir'>) => {
      cacheDir = config.cacheDir;
    },
    transform: async (source: string, id: string) => {
      const file = id.replace(/\?.*$/, '').replaceAll('\\', '/');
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
      const wrapper = guardPhysics(source);
      const legacy = await legacyAsset(input, cacheDir);
      const path = relative(dirname(file), legacy).replaceAll('\\', '/');
      const specifier = path.startsWith('.') ? path : './' + path;
      const probe =
        'WebAssembly.validate(new Uint8Array(' + JSON.stringify(PROBE) + '))';
      const select =
        'module_or_path:' + probe + '?rapierWasmNative:rapierWasmMvp';
      const code = [
        'import rapierWasmNative from "./' + BINARY + '?url";',
        'import rapierWasmMvp from ' + JSON.stringify(specifier + '?url') + ';',
        BOUNDED_WASM,
        wrapper.replace(init[0], select),
      ].join('\n');
      return { code, map: null };
    },
  } satisfies Plugin;
}
