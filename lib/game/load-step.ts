declare const __HOOF_COURSE_MEDIA__: Readonly<Record<string, string>>;

/** Production requests follow the exact sheet and sound versions used by this
 * build. Source-level tests and the dev server use unmodified public paths. */
export function courseMediaPath(path: string) {
  if (typeof __HOOF_COURSE_MEDIA__ === 'undefined') return path;
  return __HOOF_COURSE_MEDIA__[path] ?? path;
}

/**
 * Limit one network or native wait to the same 20 seconds used for a sound.
 * Each operation has its own budget. A progressing course on a slow device
 * can take longer. Keep observing late failures, including native operations
 * such as WebGL initialisation that cannot themselves be cancelled.
 */
export async function loadStep<T>(
  label: string,
  start: (signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal,
) {
  if (parent?.aborted)
    throw new DOMException('Loading cancelled', 'AbortError');
  const operation = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  try {
    return await new Promise<T>((resolve, reject) => {
      cancel = () => {
        reject(
          new DOMException(label + ' interrupted. Try again.', 'AbortError'),
        );
        operation.abort();
      };
      parent?.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(() => {
        reject(new Error(label + ' timed out. Try again or reload this tab.'));
        operation.abort();
      }, 20_000);
      start(operation.signal).then(resolve, reject);
    });
  } finally {
    clearTimeout(timer);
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

/** Native HUD images also provide texture pixels on phones without ImageBitmap. */
export async function decodedImage(
  path: string,
  signal: AbortSignal,
  texture = false,
) {
  const image = new Image();
  // HUD requests must match React's plain <img> so decoded pixels are reused.
  if (texture) image.crossOrigin = 'anonymous';
  const cancel = () => {
    image.onload = image.onerror = null;
    image.removeAttribute('src');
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
  } finally {
    image.onload = image.onerror = null;
    signal.removeEventListener('abort', cancel);
  }
}
