import type { FlightCrew } from '../../catalogue/crew';
import type { EyeYoYo } from '../../catalogue/wreck';
import { type ArcadeShot, eyeBox } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

type Visit = NonNullable<FlightCrew['witness']>;
interface Point {
  x: number;
  y: number;
}

function span(age: number, start: number, crest: number, end: number) {
  return smoothStep(start, crest, age) * (1 - smoothStep(crest, end, age));
}

/** A projected direction across a spherical eye, in normalized portrait
 * height. Reflect the current pose at precisely that spot on the cornea. */
function follow(
  shot: ArcadeShot,
  box: ReturnType<typeof eyeBox>,
  age: number,
  reduced: boolean,
) {
  const { x, y, height } = box;
  const dx = shot.x - x,
    dy = shot.y - y;
  const span = Math.hypot(dx, dy, height);
  const live = reduced ? 0 : smoothStep(0.17, 0.48, age);
  const focusX = live * ((0.093 * dx) / span + 0.014 * Math.sin(9 * age));
  const focusY = live * ((0.035 * dy) / span + 0.006 * Math.cos(7 * age));
  return {
    focusX,
    focusY,
    x: x + (focusX - 0.009) * height,
    y: y + (focusY + 0.054) * height,
  };
}

function blink(since: number, verdict: number, won: boolean) {
  const inspect = 1 - smoothStep(0.143, 0.38, since);
  const suspicious = 0.61 * span(since, 0.48, 0.54, 0.63);
  if (verdict < 0) return Math.max(inspect, suspicious);
  return won ? 0 : 0.98 * span(verdict, 0, 0.098, 0.27);
}

// Flight seconds throughout. The pop, film tear and eyelid all reverse when
// scrubbing. A missed roll gets a longer take for the single descending tear.
function observation(
  shot: ArcadeShot,
  time: number,
  visit: Visit,
  reduced: boolean,
) {
  const box = eyeBox(shot);
  const age = time - visit.since;
  const won = visit.verdict?.won ?? false;
  const result = visit.verdict ? time - visit.verdict.at : -1;
  const departure = smoothStep(0.53, won ? 0.91 : 1.13, result);
  const open = smoothStep(0, 0.287, age) * (1 - departure);
  const pupil = follow(shot, box, age, reduced);
  return {
    ...box,
    pupil,
    open,
    won,
    result,
    blink: reduced ? 0 : blink(age, result, won),
    pupilSize: reduced
      ? 0.12
      : 0.18 * span(age, 0, 0.4, 0.67) + 0.43 * smoothStep(0.67, 1.14, age),
    surprise: won ? smoothStep(0.016, 0.159, result) : 0,
    tear: won ? 0 : span(result, 0.071, 0.43, 1.12),
  };
}

/** Pupil and surrounding face in screen pixels. All reaction ages use
 * the recording clock in seconds, including when seeking backwards. */
export type EyePose = ReturnType<typeof observation>;

/** No visit is inferred from the current rules when playing older saves. */
export function eyePose(shot: ArcadeShot, s: GameState, reduced: boolean) {
  const visit = s.crew?.witness;
  if (!visit || s.phase !== 'flight') return;
  const movie = observation(shot, s.phaseTime, visit, reduced);
  return movie.open > 0 ? movie : undefined;
}

function takeoff(
  shot: ArcadeShot,
  visit: Visit,
  s: GameState,
  age: number,
  reduced: boolean,
) {
  const box = observation(shot, visit.verdict?.at ?? 0, visit, reduced);
  const { pupil } = box;
  const motion = Number(!reduced);
  const release = smoothStep(0.164, 0.653, age);
  const pop = span(age, 0, 0.206, 0.61) * motion;
  const land = span(age, 0.397, 0.754, 1.167) * motion;
  const wave = age * 4.7;
  // Carry the globe like a helium balloon once the examiner goes home.
  const pocket = Math.min(
    box.width * 0.422,
    shot.h * 0.18,
    shot.w * 0.177,
    133,
  );
  const sway = motion * 0.09 * pocket;
  const toX = pocket * 0.81 + sway * Math.sin(wave);
  const toY = shot.top + 5 + pocket * 0.78 + sway * Math.cos(wave * 0.81);
  const x = pupil.x + (toX - pupil.x) * release + box.width * 0.085 * pop;
  const y =
    pupil.y + (toY - pupil.y) * release + pocket * (pop * 0.47 - 0.12 * land);
  const size =
    box.width * (0.311 * (1 - release) + 0.27 * pop) +
    pocket * (release + 0.073 * land);
  const tie = smoothStep(0.23, 0.53, age);
  const lean = shot.subjectZoom ?? shot.zoom;
  return {
    x,
    y,
    size,
    root: {
      x: pupil.x + (shot.x - 52 * lean - pupil.x) * tie,
      y: pupil.y + (shot.y + 5 * lean - pupil.y) * tie,
    },
    angle:
      Math.atan2(shot.y - y, shot.x - x) +
      motion * (s.rotation * release + 0.18 * Math.sin(wave)),
    alpha: smoothStep(0, 0.087, age),
  };
}

/** Recoil from the pupil's original mark, then billow on every roll. */
export function freeEye(shot: ArcadeShot, s: GameState, reduced: boolean) {
  const visit = s.crew?.witness;
  if (s.phase !== 'flight' || !visit?.verdict?.won) return;
  return takeoff(shot, visit, s, s.phaseTime - visit.verdict.at, reduced);
}

interface Wreck {
  time: number;
  focusX: number;
  focusY: number;
  bodies: readonly (Point & { id: number })[];
  eye?: EyeYoYo;
}

/** Measure from the actual lead and eye after any optical magnification.
 * No dangling cord if a cut or retirement lost one end. */
export function crashCord(shot: ArcadeShot, w: Wreck) {
  const { eye } = w;
  if (!eye || eye.snapped !== undefined) return;
  const a = w.bodies.find((p) => p.id === eye.leadId);
  const b = w.bodies.find((p) => p.id === eye.bodyId);
  if (!a || !b) return;
  return {
    x: shot.x + (b.x - w.focusX) * shot.zoom,
    y: shot.y + (b.y - w.focusY) * shot.zoom,
    root: {
      x: shot.x + (a.x - w.focusX) * shot.zoom,
      y: shot.y + (a.y - w.focusY) * shot.zoom,
    },
  };
}
