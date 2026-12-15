/**
 * One export's pending native operations. A hidden tab may never deliver
 * another animation frame, and some encoders never send their last event.
 * The first interruption releases every wait and wins over later signals.
 */
export class ExportTask {
  private failure?: Error;
  private pending = new Set<(cause: Error) => void>();
  private listeners: (() => void)[] = [];

  constructor(signal?: AbortSignal) {
    if (!signal) return;
    if (signal.aborted) this.cancel();
    else this.watch(signal, 'abort', () => this.cancel());
  }

  /** Subscribe only for the lifetime of this particular renderer and stream. */
  watch(target: EventTarget, type: string, listener: () => void) {
    target.addEventListener(type, listener);
    this.listeners.push(() => target.removeEventListener(type, listener));
  }

  /** End in-flight waits immediately, preserving the first diagnostic. */
  fail(error: Error) {
    if (this.failure) return;
    this.failure = error;
    for (const stop of this.pending) stop(error);
    this.pending.clear();
  }

  private cancel() {
    this.fail(new DOMException('Export cancelled', 'AbortError'));
  }

  /** Refuse to start more work after cancellation, even between two awaits. */
  check() {
    if (this.failure) throw this.failure;
  }

  /**
   * Launch inside the original call stack to preserve user activation. The
   * returned promise settles on cancellation even if native work hangs, and
   * still handles a late rejection from that work.
   */
  async wait<T>(start: () => Promise<T>, limitMs: number, message: string) {
    this.check();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let interrupt!: (error: Error) => void;
    try {
      const value = await new Promise<T>((resolve, reject) => {
        interrupt = reject;
        this.pending.add(interrupt);
        timer = setTimeout(() => this.fail(new Error(message)), limitMs);
        start().then(resolve, reject);
      });
      this.check();
      return value;
    } finally {
      clearTimeout(timer);
      this.pending.delete(interrupt);
    }
  }

  /** Wait for one display refresh without retaining a callback after abort. */
  frame(): Promise<number> {
    this.check();
    return new Promise((resolve, reject) => {
      const interrupt = (error: Error) => {
        cancelAnimationFrame(id);
        reject(error);
      };
      const id = requestAnimationFrame((now) => {
        this.pending.delete(interrupt);
        resolve(now);
      });
      this.pending.add(interrupt);
    });
  }

  /** Drop listeners before stopping tracks or tearing down the audio context. */
  dispose() {
    for (const unwatch of this.listeners) unwatch();
    this.listeners.length = 0;
    this.cancel();
  }
}
