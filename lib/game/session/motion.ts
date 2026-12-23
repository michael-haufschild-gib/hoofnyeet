import { sceneRate } from '../data/motion-clock';
import { STEP, TRACK, trampolineDip, type GameState } from '../game-state';
import { betweenBodies } from '../replay';

function turn(a: number, b: number, amount: number) {
  const angle = b - a;
  return a + Math.atan2(Math.sin(angle), Math.cos(angle)) * amount;
}

// The launch tick is still on the bed. Its fractional paint belongs
// to the last bit of recoil, just before the first airborne stride.
function recoil(s: GameState, lag: number): GameState {
  const end = Math.ceil(TRACK.compressionTime / STEP) * STEP;
  const phaseTime = (s.phase === 'flight' ? end : s.phaseTime) - lag;
  const y = TRACK.surface + trampolineDip({ phase: 'compression', phaseTime });
  return {
    ...s,
    phase: 'compression',
    phaseTime,
    y,
    launched: false,
    crew: undefined,
  };
}

/** True while the live picture can advance between physical samples. */
export function inMotion(s: GameState) {
  if (
    (s.contentVersion ?? 0) < 11 ||
    !s.reactive ||
    s.failed ||
    s.paused ||
    s.hitStop
  )
    return false;
  if (s.phase === 'landing')
    return !!s.wreck?.show?.rolling && !s.wreck.show.stomp?.strike;
  return (
    (s.phase === 'runup' && !s.firstRun) ||
    s.phase === 'approach' ||
    s.phase === 'compression' ||
    s.phase === 'flight'
  );
}

/** On a 120 Hz display the live clock earns alternately one and two
 * solver steps. Draw at the exact display time one solver tick behind.
 * Positions always lie between real samples, even across a reversal.
 * Commands, sound, scoring and the saved poses keep their original tick. */
export class LiveMotion {
  // Only the synchronous paint sees these bodies. Keep a single spare
  // cast across frames without ever writing to a recorded pose.
  private readonly shells: NonNullable<GameState['wreck']>['bodies'] = [];
  private phase?: GameState['phase'];
  private time = 0;
  private x = 0;
  private y = 0;
  private angle = 0;
  private wreck?: GameState['wreck'];

  readonly capture = (s: GameState) => {
    this.phase = s.phase;
    this.time = s.time;
    this.x = s.x;
    this.y = s.y;
    this.angle = s.rotation;
    this.wreck = s.wreck;
  };

  /** Bracket the very first contact, even if several flight ticks
   * and just one solver tick landed in the same refresh interval. */
  contact(pose: NonNullable<GameState['wreck']>) {
    this.phase = 'landing';
    this.wreck = pose;
  }

  view(s: GameState, remainder: number): GameState {
    if (!inMotion(s)) return s;
    const lag = Math.max(0, STEP - remainder * sceneRate(s));
    if (s.phase === 'flight' && !s.phaseTime && lag) return recoil(s, lag);
    if (s.phase === 'compression') return recoil(s, Math.min(s.phaseTime, lag));
    if (this.phase !== s.phase || this.time >= s.time) return s;
    if (s.phase === 'landing') return this.ground(s, lag);
    const t = Math.min(1, lag / (s.time - this.time));
    return {
      ...s,
      phaseTime: Math.max(0, s.phaseTime - lag),
      runwayPin: s.phase === 'runup' ? s.x : undefined,
      x: s.x + (this.x - s.x) * t,
      y: s.y + (this.y - s.y) * t,
      rotation: turn(s.rotation, this.angle, t),
    };
  }

  private ground(s: GameState, lag: number): GameState {
    const w = s.wreck,
      prior = this.wreck;
    if (!w || !prior || prior.time >= w.time) return s;
    const t = Math.min(1, lag / (w.time - prior.time));
    return {
      ...s,
      phaseTime: Math.max(0, s.phaseTime - lag),
      wreck: { ...w, ...betweenBodies(w, prior, t, this.shells) },
    };
  }
}
