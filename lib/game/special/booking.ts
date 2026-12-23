import type { WorldId } from '../content';
import { quietFor } from './costumes';

/** A diagnostic for the current renderer. If a request settles late, the
 * following frame can bind its original picture without restarting a run. */
export class StandIns {
  readonly waiting = new Map<string, unknown>();

  private readonly latest = new Map<string, symbol>();

  private report(key: string, ticket: symbol, ok: boolean, error?: unknown) {
    if (this.latest.get(key) !== ticket) return;
    this.latest.delete(key);
    if (ok) this.waiting.delete(key);
    else this.waiting.set(key, error);
  }

  optional(key: string, request: Promise<void>, signal?: AbortSignal) {
    const ticket = Symbol();
    this.latest.set(key, ticket);
    // An illustration may still arrive after the game accepted its stand-in.
    // Only this booking's newest request can clear or report its fault.
    const actual = request.then(
      () => this.report(key, ticket, true),
      (error: unknown) => this.report(key, ticket, false, error),
    );
    return this.deadline(
      actual,
      signal,
      () => {
        if (this.latest.get(key) === ticket) this.waiting.set(key, 'late');
      },
      () => {
        if (this.latest.get(key) === ticket) this.latest.delete(key);
      },
    );
  }

  private async deadline(
    work: Promise<void>,
    signal: AbortSignal | undefined,
    late: () => void,
    abandon: () => void,
  ) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel: (() => void) | undefined;
    try {
      const limit = new Promise<void>((resolve, reject) => {
        cancel = () => {
          abandon();
          reject(
            signal?.reason ?? new DOMException('Show cancelled', 'AbortError'),
          );
        };
        if (signal?.aborted) return cancel();
        signal?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => {
          late();
          resolve();
        }, 1800);
      });
      await Promise.race([work, limit]);
    } finally {
      clearTimeout(timer);
      if (cancel) signal?.removeEventListener('abort', cancel);
    }
  }
}

/** The optional shared pages are separate from the local page. They stay
 * decoded across stops, and only Gentle mode needs the replacement art. */
export function costumesFor(id: WorldId, gentle?: boolean) {
  const sheets: `special-${string}`[] = ['special-air', 'special-ground'];
  if (gentle) sheets.push(...quietFor(id));
  return sheets;
}
