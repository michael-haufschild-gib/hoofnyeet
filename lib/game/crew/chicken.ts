import type { Bindings } from '../session/bindings';
import { CONTENT_VERSION } from '../content';
import {
  act,
  createClock,
  createGame,
  jumpTarget,
  TRACK,
  type Action,
} from '../simulation';
import {
  GOLD_QUALITY,
  goldBand,
  launchPercent,
} from '../catalogue/encores/runway';
import { sceneRate } from '../data/motion-clock';
import { gallop } from '../session/gallop';

type Result =
  | 'waiting'
  | 'run-first'
  | 'running'
  | 'green'
  | 'early'
  | 'late'
  | 'jump'
  | 'perfect'
  | 'safe';

function ready(contentVersion: number) {
  const s = createGame();
  s.contentVersion = contentVersion;
  s.reactive = true;
  s.phase = 'runup';
  // The old timed lesson starts closer so the green band fits the toy.
  if (contentVersion < 10) {
    s.x = 503;
    s.speed = 178;
  }
  return s;
}

/** The tabletop lesson uses the live runway, input cadence and spring.
 * No renderer, physics engine, scores or permanent state. */
export class Rehearsal {
  state: ReturnType<typeof ready>;
  lastGallop = -Infinity;
  active = false;
  private impatient = false;
  readonly held = new Set<string>();
  readonly save: Bindings;
  readonly run: { assisted: boolean };
  readonly contentVersion: number;
  private readonly start: number;
  private readonly clock = createClock();
  constructor(
    keys: Bindings,
    assisted: boolean,
    contentVersion: number = CONTENT_VERSION,
  ) {
    this.contentVersion = contentVersion;
    this.state = ready(contentVersion);
    this.start = this.state.x;
    this.save = keys;
    this.run = { assisted };
  }

  /** The grade appears at compression. A new Run works immediately,
   * including the last few frames before the chicken comes to rest. */
  press(action: Action, binding?: string) {
    if (!this.active && action === 'secondary' && this.contentVersion >= 10) {
      this.impatient = true;
      return;
    }
    if (
      !this.active ||
      this.state.phase === 'compression' ||
      this.state.launched
    ) {
      if (action !== 'primary') return;
      this.state = ready(this.contentVersion);
      this.impatient = false;
      this.clock.reset();
      this.held.clear();
      this.active = true;
    }
    if (this.state.phase !== 'runup') return;
    if (action === 'primary') {
      this.lastGallop = this.state.time;
      if (binding) this.held.add(binding);
    }
    act(this.state, action);
    this.state.events.length = 0;
  }

  /** Use just the jump and spring. Settle on a still punchline. */
  advance(dt: number) {
    if (!this.active) return;
    const s = this.state;
    this.clock.advance(
      s,
      dt,
      () => gallop(this),
      this.contentVersion >= 10 ? sceneRate : undefined,
    );
    s.events.length = 0;
    if (s.failed || (s.launched && s.phaseTime >= 0.259)) {
      this.held.clear();
      this.active = false;
    }
  }

  private result(hot: boolean): Result {
    const s = this.state;
    if (!s.taps) return 'waiting';
    if (s.failed)
      return s.x < TRACK.trampoline - TRACK.width / 2 ? 'early' : 'late';
    if (s.phase === 'compression' || s.launched)
      return s.quality >= GOLD_QUALITY ? 'perfect' : 'safe';
    if (s.phase === 'approach') return 'jump';
    return hot ? 'green' : 'running';
  }

  private toPercent(x: number) {
    return 8 + (76 * (x - this.start)) / (TRACK.trampoline - this.start);
  }

  /** Coordinates in percent of the small printed racecourse. */
  pose() {
    const { x, y } = this.state;
    const gate = jumpTarget(this.state);
    const band = gate.guided ? undefined : goldBand(gate);
    const hot = gate.ready && this.state.phase === 'runup';
    const result: Result = this.impatient ? 'run-first' : this.result(hot);
    return {
      x: Math.min(95, this.toPercent(x)),
      y,
      start: this.toPercent(gate.start),
      end: this.toPercent(gate.end),
      guided: gate.guided,
      gold: band
        ? {
            left: this.toPercent(band.left),
            width: this.toPercent(band.right) - this.toPercent(band.left),
          }
        : null,
      launch: launchPercent(this.state),
      early: (this.state.takeoffError ?? 0) < 0,
      hot,
      result,
    };
  }
}
