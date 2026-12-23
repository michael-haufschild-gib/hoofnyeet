import { getResolutionOfUrl, ImageSource, Texture } from 'pixi.js';
import { WORLDS } from '../content';
import { WILD_FEET } from '../catalogue/shoes/footwear';
import {
  courseMediaPath,
  decodedImage,
  LoadBatch,
  loadStep,
  releaseImage,
} from '../load-step';
import { choosesInStyles, slimPrint } from '../data/slim-prints';
import { looseSpritePaths } from '../data/sprite-list';
import { venuePictures } from './visitors';

const manifestError =
  'Sprite list unavailable. Check your connection and try again.';

declare const __HOOF_SPRITE_PATHS__: ReturnType<typeof looseSpritePaths>;

/** Shipped arenas use the list checked with their atlases. Development
 * still reads the latest drawings on each attempt, including retries. */
export async function spritePaths(signal: AbortSignal) {
  if (signal.aborted)
    throw new DOMException('Sprite list cancelled', 'AbortError');
  if (typeof __HOOF_SPRITE_PATHS__ !== 'undefined')
    return __HOOF_SPRITE_PATHS__;
  const response = await fetch('/art/sprites.json', { signal });
  if (!response.ok) throw new Error(manifestError);
  return looseSpritePaths(await response.json(), manifestError);
}

interface SharedPicture {
  owners: Map<ArenaArtwork, 'live' | 'archived'>;
  request?: { pending: Promise<Texture>; cancel: AbortController };
  encoded?: Blob;
  texture?: Texture;
}

const pictures = new Map<string, SharedPicture>();
const localArt = new Set(
  WORLDS.flatMap(({ id, art }) => [
    art,
    ...venuePictures(id).map(({ path }) => path),
  ]).concat(WILD_FEET.map((id) => '/arcade/stomp-' + id + '.webp')),
);

// These sheets also appear in CSS. A separate fetch can replace the
// browser's image cache entry and force the next page icon to download again.
const pageSheets = new Set([
  '/arcade/crew.webp',
  '/arcade/passengers.webp',
  '/arcade/kit-dental.webp',
  '/arcade/kit-heckle.webp',
  '/arcade/kit-jury.webp',
  '/arcade/kit-rally.webp',
  '/arcade/kit-revenge.webp',
]);

function readers(shared: SharedPicture) {
  let live = 0;
  for (const state of shared.owners.values()) if (state === 'live') live++;
  return live;
}

// A film may outlast a print in the live gallery. Once both readers have
// moved on, keep only compressed bytes and the stable Pixi handles.
function archiveUnused(shared: SharedPicture) {
  if (!shared.encoded || readers(shared)) return;
  shared.request?.cancel.abort();
  shared.request = undefined;
  const source = shared.texture?.source;
  if (!source?.resource) return;
  source.unload();
  releaseSource(source);
}

/** Return a disposable snapshot for this renderer's idle texture sweep. */
export function uploadedPictures(uid: number) {
  const active: Texture['source'][] = [];
  for (const { texture } of pictures.values()) {
    if (texture?.source._gpuData[uid]) active.push(texture.source);
  }
  return active;
}

/** The live stage and a simultaneous clip export can share decoded pixels.
 * Dispose the source only after both contexts have stopped using it.
 */
export class ArenaArtwork {
  private readonly held = new Set<string>();
  private readonly work = new AbortController();
  private readonly sheets = new LoadBatch();

  get signal() {
    return this.work.signal;
  }

  /** Every renderer has at most one claim on each picture. */
  load(path: string): Promise<Texture> {
    if (this.signal.aborted)
      return Promise.reject(new DOMException('Arena closed', 'AbortError'));
    const shared: SharedPicture = pictures.get(path) ?? { owners: new Map() };
    shared.owners.set(this, 'live');
    pictures.set(path, shared);
    this.held.add(path);
    shared.request ??= startPicture(path, shared, this.sheets);
    return shared.request.pending;
  }

  /** A source may only be evicted by its last reader. */
  exclusive(path: string) {
    const shared = pictures.get(path);
    return shared?.owners.get(this) === 'live' && readers(shared) === 1;
  }

  /** Drop this gallery's decoded claim without forcing a return download. */
  archive(path: string) {
    const shared = pictures.get(path);
    if (!shared?.encoded || !shared.texture || !shared.owners.has(this))
      return false;
    shared.owners.set(this, 'archived');
    archiveUnused(shared);
    return true;
  }

  /** Abandon an unfinished read while keeping any decoded picture intact. */
  releasePending(path: string) {
    if (!pictures.get(path)?.texture) this.release(path);
  }

  private release(path: string) {
    this.held.delete(path);
    const shared = pictures.get(path);
    if (!shared || !shared.owners.delete(this)) return;
    if (shared.owners.size) return archiveUnused(shared);
    pictures.delete(path);
    shared.request?.cancel.abort();
    shared.texture?.destroy(true);
  }

  /** Abort only the last reader's download and drop both CPU and GPU data. */
  dispose() {
    this.work.abort();
    for (const path of this.held) this.release(path);
  }
}

type Pixels = ImageBitmap | HTMLImageElement;

function releasePixels(pixels: Pixels) {
  if ('close' in pixels) pixels.close();
  else releaseImage(pixels);
}

function releaseSource(source: Texture['source']) {
  if (source.resource) releasePixels(source.resource);
  source.resource = null;
}

async function download(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Illustration unavailable. Try again.');
  return response.blob();
}

async function decodeBlob(blob: Blob, signal: AbortSignal) {
  const url = URL.createObjectURL(blob);
  const revoke = () => URL.revokeObjectURL(url);
  signal.addEventListener('abort', revoke, { once: true });
  try {
    return await decodedImage(url, signal, { anonymous: true });
  } finally {
    signal.removeEventListener('abort', revoke);
    if (!signal.aborted) revoke();
  }
}

function alternateSheet(path: string) {
  if (path === '/arcade/faces.webp' || path.startsWith('/arcade/props-'))
    return courseMediaPath(path.replace(/\.webp$/, '.avif'));
  if (path === '/arcade/crew.webp' && choosesInStyles())
    return courseMediaPath('/arcade/crew.avif');
  return undefined;
}

// Keep Pixi's default bitmap colour conversion and premultiplication.
// Own the request because the worker loader cannot abort a stalled fetch,
// and attempting to unload it waits on the very same pending promise.
async function readPixels(
  path: string,
  shared: SharedPicture,
  signal: AbortSignal,
): Promise<Pixels> {
  const url = courseMediaPath(await slimPrint(path));
  const local = localArt.has(path) || path.startsWith('/arcade/wipeout-');
  const avif = alternateSheet(path);
  // Match plain <img> and CSS requests, including their credentials mode.
  // Local art needs its original bytes to restore evicted pixels offline.
  if (
    !local &&
    typeof Image === 'function' &&
    (avif || pageSheets.has(path) || path.startsWith('/arcade/gear/'))
  )
    return decodedImage(url, signal, { avif });
  if (!local && typeof createImageBitmap !== 'function')
    return decodedImage(url, signal, { anonymous: true });
  const blob = shared.encoded ?? (await download(url, signal));
  if (signal.aborted) throw new DOMException('Image cancelled', 'AbortError');
  if (local) shared.encoded = blob;
  if (typeof createImageBitmap !== 'function') return decodeBlob(blob, signal);
  return createImageBitmap(blob);
}

// Single-pixel ink shimmers when a moving actor covers only a fraction of
// its printed cell. Limit the chain to the sheet's bleed allowance. The
// scenery, text, and full-size cutouts stay at their original resolution.
function inkLevels(path: string) {
  if (/^\/arcade\/(props-|fan-|wipeout-|butchery\.)/.test(path)) return 2;
  if (
    /^\/arcade\/(kit-jury|faces|crew|passengers|surrender|cargo)\.webp$/.test(
      path,
    )
  )
    return 1;
  return 0;
}

function pictureTexture(path: string, pixels: Pixels) {
  const label = new URL(path, document.baseURI).href;
  const levels = inkLevels(path);
  const source = new ImageSource({
    label,
    resource: pixels,
    autoGenerateMipmaps: levels > 0,
    // Pick one prefiltered size. Blending two levels can change the last
    // color bit on identical mesh poses. Keep both texel filters bilinear.
    mipmapFilter: levels ? 'nearest' : 'linear',
    lodMaxClamp: levels || undefined,
    resolution: getResolutionOfUrl(path),
    alphaMode: 'premultiply-alpha-on-upload',
  });
  // A GL unload alone can mean context loss. Only archiving or destruction
  // closes the current pixels, which may have changed since first creation.
  source.once('destroy', releaseSource);
  return new Texture({ source, label });
}

function failedPicture(
  path: string,
  shared: SharedPicture,
  cancel: AbortController,
) {
  if (shared.request?.cancel !== cancel) return;
  shared.request = undefined;
  if (!shared.texture) {
    if (pictures.get(path) === shared) pictures.delete(path);
    return;
  }
  // Every reader waiting on this decode failed. An independent export can
  // now decode the saved bytes without leaving a claim in a failed gallery.
  for (const owner of shared.owners.keys())
    shared.owners.set(owner, 'archived');
}

function startPicture(path: string, shared: SharedPicture, batch: LoadBatch) {
  const cancel = new AbortController();
  // Cancellation can win after decoding but before loadStep publishes its
  // result. Hold that bitmap until the Pixi source takes ownership.
  let unclaimed: Pixels | undefined;
  return {
    cancel,
    pending: loadStep(
      'Illustration',
      async (signal) => {
        const pixels = await readPixels(path, shared, signal);
        if (signal.aborted) {
          releasePixels(pixels);
          throw new DOMException('Image cancelled', 'AbortError');
        }
        unclaimed = pixels;
        return pixels;
      },
      cancel.signal,
      batch,
    )
      .then((pixels) => {
        if (cancel.signal.aborted)
          throw new DOMException('Arena closed', 'AbortError');
        if (shared.texture) shared.texture.source.resource = pixels;
        else shared.texture = pictureTexture(path, pixels);
        unclaimed = undefined;
        return shared.texture;
      })
      .catch((error) => {
        if (unclaimed) releasePixels(unclaimed);
        failedPicture(path, shared, cancel);
        throw error;
      }),
  };
}
