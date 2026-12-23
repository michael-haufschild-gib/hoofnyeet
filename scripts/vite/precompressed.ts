import { brotliCompress, constants, gzip } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { Connect, Plugin } from 'vite';

const brotli = promisify(brotliCompress);
const deflate = promisify(gzip);
// Match only hashed, flat build outputs. Never look up a user-supplied
// directory, a percent escape, an unversioned asset or a source map.
const asset = /^assets\/[\w.-]+-[\w-]{8,}\.(js|wasm|css)$/;
const types = new Map([
  ['wasm', 'application/wasm'],
  ['js', 'text/javascript; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
]);

function assetType(name: string) {
  if (/^assets\/effects-[a-f0-9]{12}\.bin$/.test(name))
    return 'application/octet-stream';
  return types.get(asset.exec(name)?.[1] ?? '');
}

/** Write both variants of the exact final files, keeping the unencoded
 * originals for ordinary static hosts and WebAssembly streaming fallback. */
export async function packFile(dir: string, name: string) {
  if (!assetType(name)) return;
  const file = resolve(dir, name);
  const plain = await readFile(file);
  if (plain.length < 4096) return;
  const [br, gz] = await Promise.all([
    brotli(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }),
    deflate(plain, { level: 9 }),
  ]);
  if (gz.length >= plain.length || br.length >= plain.length) return;
  await Promise.all([writeFile(file + '.br', br), writeFile(file + '.gz', gz)]);
}

function preferences(header: string) {
  const quality = new Map<string, number>();
  for (const item of header.toLowerCase().split(',')) {
    const [key, value] = item.trim().split(/\s*;\s*q\s*=\s*/);
    if (!key) continue;
    const q = value === undefined ? 1 : Number(value);
    quality.set(key, q > 0 && q <= 1 ? q : 0);
  }
  return quality;
}

function encoding(header: string) {
  const quality = preferences(header);
  const any = quality.get('*') ?? 0;
  const br = quality.get('br') ?? any;
  const gz = quality.get('gzip') ?? any;
  if (!br && !gz) return undefined;
  return br >= gz ? 'br' : 'gzip';
}

function variant(dir: string, req: Connect.IncomingMessage) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return;
  const name = req.url?.split('?', 1)[0]?.slice(1) ?? '';
  const type = assetType(name);
  if (!type || req.headers.range) return;
  const codec = encoding(req.headers['accept-encoding'] ?? '');
  const suffix = codec === 'br' ? '.br' : '.gz';
  return { type, codec, file: resolve(dir, name + suffix) };
}

/** Preview with the same content negotiation expected of the CDN.
 * Without a matching sidecar the ordinary Vite handler remains in charge. */
export function servePacked(dir: string): Connect.NextHandleFunction {
  return (req, res, next) => {
    const choice = variant(dir, req);
    if (!choice) return next();
    res.appendHeader('Vary', 'Accept-Encoding');
    const { file, codec, type } = choice;
    if (!codec) return next();
    void readFile(file).then(
      (data) => {
        res.setHeader('Cache-Control', 'public,max-age=31536000,immutable');
        res.setHeader('Content-Type', type);
        res.setHeader('Content-Encoding', codec);
        res.setHeader('Content-Length', data.length);
        res.end(req.method === 'HEAD' ? undefined : data);
      },
      () => next(),
    );
  };
}

/** Precompress code, physics and sound banks during builds. HTTP content
 * decoding restores the original packet offsets before the mixer reads them. */
export function precompressed(): Plugin {
  return {
    name: 'packed-arcade-assets',
    async writeBundle(options, bundle) {
      const dir = options.dir;
      if (dir)
        await Promise.all(
          Object.keys(bundle).map((name) => packFile(dir, name)),
        );
    },
    configurePreviewServer(server) {
      const { root, build } = server.config;
      server.middlewares.use(servePacked(resolve(root, build.outDir)));
    },
  };
}
