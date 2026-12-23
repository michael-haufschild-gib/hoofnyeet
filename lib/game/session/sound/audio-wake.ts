import type { GameEvent } from '../../game-state';
import { MAX_DRIFT } from '../../audio/music';

/** A user gesture opening the native audio device. Keep only the current
 * input turn. Later frames cannot pile up behind an unresponsive device. */
export class AudioWake {
  readonly ready: Promise<void>;
  private readonly started = performance.now();
  private accepting: boolean;
  private readonly events: GameEvent[] = [];

  constructor(ready: Promise<void>, live: boolean) {
    this.ready = ready;
    this.accepting = live;
    if (live)
      queueMicrotask(() => {
        this.accepting = false;
      });
  }

  hold(event: GameEvent) {
    if (this.accepting) this.events.push(event);
  }

  /** A pause still needs the native completion even after dropping the input. */
  discard() {
    this.accepting = false;
    this.events.length = 0;
  }

  fresh() {
    return performance.now() - this.started <= MAX_DRIFT * 1000
      ? this.events
      : [];
  }
}
