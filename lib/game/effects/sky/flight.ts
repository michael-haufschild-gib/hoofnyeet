import { noise } from '../../catalogue/escalation';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { descentProgress } from '../motion/descent';

/** Seconds of flight reserved for the spring's launch and takeoff cues. */
export const ENTRANCE = 0.56;
/** Simulated seconds between attacks on the courier. */
export const LAP = 1.72;

/** Walk the full bill before repeating a suspect on an extended flight.
 * The first strike is lap zero. Every run has its own starting point and stride. */
export function suspect(seed: number, lap: number) {
  const start = Math.floor(noise(seed, 822) * 8);
  const stride = 2 * Math.floor(noise(seed, 823) * 4) + 1;
  return (start + lap * stride) % 8;
}

function eye(s: GameState) {
  const visit = s.crew?.witness;
  if (!visit) return 0;
  const age = s.phaseTime;
  const leave = visit.verdict
    ? smoothStep(0.18, 0.9, age - visit.verdict.at)
    : 0;
  return smoothStep(0, 0.51, age - visit.since) * (1 - leave);
}

// The title of a catch follows the horse. Stage the whole act above it in
// portrait or in the upper right wings on a short screen. Leave the score,
// judges and the first departing visitors their own corners.
function position(p: Players, s: GameState, shot: ArcadeShot) {
  const { w, h } = shot;
  const side = noise(s.seed, 829) < 0.5 ? -1 : 1;
  if (w >= h) {
    const size = Math.min(w / 1070, h / 440, 1.76);
    // The courier hangs off to one side of the stage. Keep that side away
    // from the judge's score.
    p.view.position.set(w * 0.787 - (side < 0 ? 78 * size : 0), h * 0.286);
    p.view.scale.set(side * size, size);
    return;
  }
  const first = 1 - smoothStep(1.72, 2.42, s.phaseTime);
  const witness = eye(s);
  // Right-hand pilots enter below the grade on a tall screen, but have
  // to pass beside the paddle on the shorter portrait phones.
  const inset = side < 0 ? 0.12 * (1 - smoothStep(590, 704, h)) : 0;
  const x = w * (0.5 + (0.212 - inset) * first + 0.22 * witness);
  const y = Math.max(h * 0.19, Math.min(h * 0.286, h * 0.38 - 86));
  const clear = Math.max(0, h * 0.37 - 199) * first;
  p.view.position.set(x, y + Math.min(42, clear) + (h * 0.393 - y) * witness);
  const size =
    Math.min(w / 393, h / 672, 1.89) * (1 - 0.258 * first - 0.32 * witness);
  const scale = size * (0.81 + 0.19 * smoothStep(485, 657, h));
  p.view.scale.set(side * scale, scale);
}

/** Phase time is the clock of both performers. Their contact doesn't rely on
 * rendering a particular tick. A late flap can reverse the entire pursuit. */
export function flight(p: Players, s: GameState, shot: ArcadeShot) {
  position(p, s, shot);
  const time = s.phaseTime;
  const elapsed = time - ENTRANCE;
  const lap = Math.floor(elapsed / LAP);
  const since = elapsed - lap * LAP - 1.06;
  const drop = descentProgress(s);
  const dive = smoothStep(0.08, 1, drop);
  const endX =
    shot.x - Math.min(shot.x * 0.6, 57 * (shot.subjectZoom ?? shot.zoom));
  const landX = (endX - p.view.x) / p.view.scale.x;
  const landY = (shot.y - p.view.y) / p.view.scale.y;
  // Wind up, converge on the fuse, recoil and recover. These pulses decay
  // to zero before the next pass, so the courier never cuts to a new pose.
  const wind =
    smoothStep(-0.5, -0.21, since) * (1 - smoothStep(-0.21, -0.04, since));
  const strike =
    smoothStep(-0.21, 0, since) * (1 - smoothStep(0.02, 0.2, since));
  const kick = smoothStep(0, 0.19, since) * (1 - smoothStep(0.19, 0.64, since));
  const begin = 1 - smoothStep(0, 0.63, elapsed);
  const drift = time * 4.7 + 6 * noise(s.seed, 834);
  const x =
    -57 -
    18 * wind +
    54 * strike -
    43 * kick +
    148 * begin +
    13 * Math.sin(drift) * (1 - strike);
  const y =
    Math.sin(drift * 1.31) * 17 * (1 - strike) - 108 * begin + 18 * kick;
  return {
    time,
    seed: s.seed,
    lap,
    since,
    drop,
    dive,
    strike,
    kick,
    wind,
    x: x + (landX - x) * dive,
    y: y + (landY - y) * dive - 42 * Math.sin(Math.PI * dive),
    landX,
    landY,
  };
}

/** A point sample in local pixels at the fuse, with lap time in seconds. */
export type Flight = ReturnType<typeof flight>;
