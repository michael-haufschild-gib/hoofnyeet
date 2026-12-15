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
import { gallop } from '../session/gallop';

type Result =
  | 'waiting'
  | 'running'
  | 'green'
  | 'early'
  | 'late'
  | 'jump'
  | 'perfect'
  | 'safe';
const start = 503;
const toPercent = (x: number) =>
  8 + (76 * (x - start)) / (TRACK.trampoline - start);

function ready() {
  const s = createGame();
  s.phase = 'runup';
  s.x = start;
  s.speed = 178;
  return s;
}

/** Optional tabletop lesson. An isolated bird starts further along the
 * actual runway. No renderer, physics engine, scores or permanent state. */
export class Rehearsal {
  state = ready();
  lastGallop = -Infinity;
  active = false;
  readonly held = new Set<string>();
  readonly save: { primaryKey: string };
  readonly run: { assisted: boolean };
  private readonly clock = createClock();
  constructor(primaryKey: string, assisted: boolean) {
    this.save = { primaryKey };
    this.run = { assisted };
  }

  /** The grade appears at compression. A new Run works immediately,
   * including the last few frames before the chicken comes to rest. */
  press(action: Action, binding?: string) {
    if (
      !this.active ||
      this.state.phase === 'compression' ||
      this.state.launched
    ) {
      if (action !== 'primary') return;
      this.state = ready();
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
    this.clock.advance(s, dt, () => gallop(this));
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

  /** Coordinates in percent of the small printed racecourse. */
  pose() {
    const { x, y } = this.state;
    const gate = jumpTarget(this.state);
    const band = goldBand(gate);
    const hot = gate.ready && this.state.phase === 'runup';
    return {
      x: Math.min(95, toPercent(x)),
      y,
      start: toPercent(gate.start),
      end: toPercent(gate.end),
      gold: band
        ? {
            left: toPercent(band.left),
            width: toPercent(band.right) - toPercent(band.left),
          }
        : null,
      launch: launchPercent(this.state),
      early: (this.state.takeoffError ?? 0) < 0,
      hot,
      result: this.result(hot),
    };
  }
}
