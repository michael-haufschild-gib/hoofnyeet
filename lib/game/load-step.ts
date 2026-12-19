declare const __HOOF_COURSE_MEDIA__: Readonly<Record<string, string>>;

/** Production requests follow the exact sheet and sound versions used by this
 * build. Source-level tests and the dev server use unmodified public paths. */
export function courseMediaPath(path: string) {
  if (typeof __HOOF_COURSE_MEDIA__ === 'undefined') return path;
  return __HOOF_COURSE_MEDIA__[path] ?? path;
}

const STALL = 20_000;

/** A bounded set of parallel reads shares the connection. A mobile browser
 * can finish a small script, two drawings and a song while the largest
 * member is still arriving. Only successful deliveries extend another read. */
export class LoadBatch {
  private readonly waiting = new Set<() => void>();
  private readonly joining = new Map<
    () => void,
    ReturnType<typeof setTimeout>
  >();
  private timer?: ReturnType<typeof setTimeout>;

  // Late arrivals get their own full window without keeping a stalled
  // sibling alive. On progress all remaining reads share one deadline.
  watch(expire: () => void) {
    const first = setTimeout(expire, STALL);
    this.joining.set(expire, first);
    return (completed: boolean) => {
      if (this.joining.delete(expire)) clearTimeout(first);
      else this.waiting.delete(expire);
      if (completed) this.advance();
      else if (!this.waiting.size) clearTimeout(this.timer);
    };
  }

  private advance() {
    for (const [expire, timer] of this.joining) {
      clearTimeout(timer);
      this.waiting.add(expire);
    }
    this.joining.clear();
    clearTimeout(this.timer);
    if (this.waiting.size)
      this.timer = setTimeout(() => {
        for (const expire of this.waiting) expire();
        this.waiting.clear();
      }, STALL);
  }
}

/** Give isolated operations their own 20 seconds. Keep observing late
 * failures even when a native operation cannot itself be cancelled. */
export async function loadStep<T>(
  label: string,
  start: (signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal,
  batch?: LoadBatch,
) {
  if (parent?.aborted)
    throw new DOMException('Loading cancelled', 'AbortError');
  const operation = new AbortController();
  let finish: ((completed: boolean) => void) | undefined;
  let cancel: (() => void) | undefined;
  let completed = false;
  try {
    const result = await new Promise<T>((resolve, reject) => {
      cancel = () => {
        reject(
          new DOMException(label + ' interrupted. Try again.', 'AbortError'),
        );
        operation.abort();
      };
      parent?.addEventListener('abort', cancel, { once: true });
      const expire = () => {
        reject(new Error(label + ' timed out. Try again or reload this tab.'));
        operation.abort();
      };
      if (batch) finish = batch.watch(expire);
      else {
        const timer = setTimeout(expire, STALL);
        finish = () => clearTimeout(timer);
      }
      start(operation.signal).then(resolve, reject);
    });
    completed = true;
    return result;
  } finally {
    finish?.(completed);
    if (cancel) parent?.removeEventListener('abort', cancel);
  }
}

/** Give input a turn between loading tasks even when a hidden tab
 * has stopped receiving animation frames. */
export function nextTask() {
  return new Promise<void>((resume) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resume();
    };
    port2.postMessage(null);
  });
}

/** Drop the fallback first so withdrawing a selected AVIF cannot start a WebP request. */
export function releaseImage(image: HTMLImageElement) {
  image.removeAttribute('src');
  image.previousElementSibling?.removeAttribute('srcset');
}

/** Native HUD images also provide texture pixels on phones without ImageBitmap. */
export async function decodedImage(
  path: string,
  signal: AbortSignal,
  { anonymous, avif }: { anonymous?: boolean; avif?: string } = {},
) {
  if (signal.aborted) throw new DOMException('Image cancelled', 'AbortError');
  const image = new Image();
  // HUD requests must match React's plain <img> so decoded pixels are reused.
  if (anonymous) image.crossOrigin = 'anonymous';
  if (avif) {
    const source = document.createElement('source');
    source.type = 'image/avif';
    source.srcset = avif;
    document.createElement('picture').append(source, image);
  }
  const cancel = () => {
    image.onload = image.onerror = null;
    releaseImage(image);
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    if (typeof image.decode === 'function') {
      image.src = path;
      await image.decode();
    } else {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error('Illustration unavailable. Try again.'));
        image.src = path;
      });
    }
    if (signal.aborted) throw new DOMException('Image cancelled', 'AbortError');
    return image;
  } catch (error) {
    if (!signal.aborted) releaseImage(image);
    throw error;
  } finally {
    image.onload = image.onerror = null;
    signal.removeEventListener('abort', cancel);
  }
}
