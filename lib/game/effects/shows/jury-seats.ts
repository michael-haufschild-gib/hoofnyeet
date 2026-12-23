import { GEESE } from '../../acts/jury';
import { GROUND_Y } from '../../art/geometry';
import { entranceTravel } from '../entrance-travel';
import { ease } from '../motion/easing';

/** Seconds of uninterrupted impact before live verdicts appear. */
export const JURY_ENTRANCE = 0.9;

/** Logical viewport with reserved score and caption space. */
export interface JuryShot {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  hudInset: number;
  captionInset: number;
  cameraX: number;
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

/**
 * Where the panel sits this frame. `scale` is the card size relative to the viewport,
 * `juryLeft` and `feet` anchor the first bird in world space. Both `arrival`
 * and `exit` are zero while the panel is seated and one at its furthest.
 */
export interface JuryLayout {
  scale: number;
  juryLeft: number;
  feet: number;
  stride: number;
  drop: number;
  tuck: number;
  travel: number;
  arrival: number;
  exit: number;
}

// The beaks, grade, name and rising eyes occupy 166 units from brows
// to skates. Keep that whole performance beside the wreck as it rolls.
function stands(r: JuryShot, age: number): JuryLayout {
  const stack = r.h >= r.w;
  const free = Math.max(1, r.h - r.hudInset - r.captionInset - 8);
  const rows = stack ? GEESE.length : 1;
  // On short portrait screens, lower the paddle toward the beak instead of
  // shrinking the number and its name below a readable size.
  const tuck = stack ? Math.max(0, Math.min(30, 166 - free / (rows * 0.6))) : 0;
  const pitch = 166 - tuck;
  const unit = Math.min(1.36, r.w / (stack ? 435 : 765), free / (pitch * rows));
  const scale = unit / r.zoom;
  const stride = stack ? 0 : 76;
  const edge = stack ? 2 : 8;
  const x = r.w - edge - (48 + 2 * stride) * unit;
  const y =
    r.hudInset + 4 + (free - pitch * rows * unit) / 2 + (pitch - 22) * unit;
  return {
    scale,
    juryLeft: (x - r.world.x) / r.zoom,
    feet: (y - r.world.y) / r.zoom,
    stride: stride * scale,
    drop: stack ? pitch * scale : 0,
    tuck,
    // The whole bench skates in from beyond the right edge and out again.
    travel: r.reduced ? 0 : (r.w - x + 52 * unit) / r.zoom,
    arrival: 1 - ease((age - JURY_ENTRANCE) / 0.42),
    exit: ease((age - 4.04) / 0.49),
  };
}

/** Keep the live panel beside Buttercup. Older replays keep their original
 * ground approach around the wreck at `focusX`. */
export function juryLayout(
  focusX: number,
  frame: JuryShot,
  verdictAge: number,
  live: boolean,
): JuryLayout {
  if (live) return stands(frame, verdictAge);
  const worldWidth = frame.w / frame.zoom;
  const cameraX = frame.cameraX;
  const arrival = Math.max(0, 1 - (verdictAge - 0.45) / 1.1);
  const exit = Math.max(0, (verdictAge - 3.9) / 0.8);
  const scale = Math.min(
    1.36,
    worldWidth / 410,
    Math.max(0.85, 0.9 / frame.zoom),
  );
  const margin = 46 * scale + 9;
  const juryLeft = Math.max(
    cameraX - worldWidth / 2 + margin,
    Math.min(
      focusX - 140 * scale,
      cameraX + worldWidth / 2 - margin - 152 * scale,
    ),
  );
  const travel = entranceTravel(
    juryLeft,
    1,
    {
      left: cameraX - worldWidth / 2,
      right: cameraX + worldWidth / 2,
    },
    1900,
    margin,
  );
  return {
    scale,
    juryLeft,
    travel,
    arrival,
    exit,
    feet: GROUND_Y - 5 * scale,
    stride: 76 * scale,
    drop: 0,
    tuck: 0,
  };
}
