import { getResolutionOfUrl, ImageSource, Texture } from 'pixi.js';
import { courseMediaPath, decodedImage, loadStep } from '../load-step';
import { requiredSprites, packed } from './atlas';

const manifestError =
  'Sprite list unavailable. Check your connection and try again.';

/** Validate the course manifest before any picture fetch, returning only sprites outside the atlases. */
export async function spritePaths(signal: AbortSignal) {
  const response = await fetch('/art/sprites.json', { signal });
  if (!response.ok) throw new Error(manifestError);
  const paths: unknown = await response.json();
  if (!paths || typeof paths !== 'object' || Array.isArray(paths))
    throw new Error(manifestError);
  const keys = Object.keys(paths);
  if (!requiredSprites.every((key) => keys.includes(key)))
    throw new Error(manifestError);
  const checked = keys.map((key) => {
    const path = '/art/sprites/' + key + '.webp';
    if (!/^[A-Za-z0-9-]+$/.test(key) || Reflect.get(paths, key) !== path)
      throw new Error(manifestError);
    return [key, path] as const;
  });
  return checked.filter(([key]) => !packed.has(key));
}

interface SharedPicture {
  owners: Set<ArenaArtwork>;
  pending: Promise<Texture>;
  cancel: AbortController;
  texture?: Texture;
}

const pictures = new Map<string, SharedPicture>();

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

  get signal() {
    return this.work.signal;
  }

  /** Every renderer has at most one claim on each picture. */
  load(path: string): Promise<Texture> {
    if (this.signal.aborted)
      return Promise.reject(new DOMException('Arena closed', 'AbortError'));
    const shared = pictures.get(path) ?? startPicture(path);
    shared.owners.add(this);
    this.held.add(path);
    return shared.pending;
  }

  /** A source may only be evicted by its last reader. */
  exclusive(path: string) {
    const owners = pictures.get(path)?.owners;
    return owners?.size === 1 && owners.has(this);
  }

  /** Abandon an unfinished read while keeping any decoded picture intact. */
  releasePending(path: string) {
    if (!pictures.get(path)?.texture) this.release(path);
  }

  private release(path: string) {
    this.held.delete(path);
    const shared = pictures.get(path);
    if (!shared || !shared.owners.delete(this) || shared.owners.size) return;
    pictures.delete(path);
    shared.cancel.abort();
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
  else pixels.removeAttribute('src');
}

// Keep Pixi's default bitmap colour conversion and premultiplication.
// Own the request because the worker loader cannot abort a stalled fetch,
// and attempting to unload it waits on the very same pending promise.
async function readPixels(path: string, signal: AbortSignal): Promise<Pixels> {
  if (typeof createImageBitmap !== 'function')
    return decodedImage(path, signal, true);
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Illustration unavailable. Try again.');
  const blob = await response.blob();
  if (signal.aborted) throw new DOMException('Image cancelled', 'AbortError');
  const pixels = await createImageBitmap(blob);
  if (!signal.aborted) return pixels;
  pixels.close();
  throw new DOMException('Image cancelled', 'AbortError');
}

function pictureTexture(path: string, pixels: Pixels) {
  const label = new URL(path, document.baseURI).href;
  const source = new ImageSource({
    label,
    resource: pixels,
    resolution: getResolutionOfUrl(path),
    alphaMode: 'premultiply-alpha-on-upload',
  });
  // Unload can mean temporary GPU eviction or context loss. Keep the CPU
  // copy available until destruction, when restoration is no longer possible.
  source.once('destroy', () => releasePixels(pixels));
  return new Texture({ source, label });
}

function startPicture(path: string) {
  const cancel = new AbortController();
  const shared: SharedPicture = {
    owners: new Set(),
    cancel,
    pending: loadStep(
      'Illustration',
      (signal) => readPixels(courseMediaPath(path), signal),
      cancel.signal,
    )
      .then((pixels) => {
        if (cancel.signal.aborted) {
          releasePixels(pixels);
          throw new DOMException('Arena closed', 'AbortError');
        }
        try {
          shared.texture = pictureTexture(path, pixels);
          return shared.texture;
        } catch (error) {
          releasePixels(pixels);
          throw error;
        }
      })
      .catch((error) => {
        if (pictures.get(path) === shared) pictures.delete(path);
        throw error;
      }),
  };
  pictures.set(path, shared);
  return shared;
}
