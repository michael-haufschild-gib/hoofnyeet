import type { BootClue } from '../acts/casting';
import type { Players } from '../effects/gear/players';
import { smoothStep } from '../weather/clock';
import type { ArcadeShot } from './sightlines';
export { clueAt } from '../catalogue/crowd-goals';

function cel(clue: BootClue, t: number, gentle: boolean) {
  switch (clue) {
    case 'quill':
    case 'cluck':
      return 'bloodyQuill';
    case 'trigger':
      return 'clawSwitch';
    case 'egg':
      return 'yolkEye';
    case 'peek':
      return 'henPeek';
    case 'pilot':
      if (t < 0.16) return 'henPeek';
      return gentle || t < 0.36 || (t > 0.53 && t < 0.61)
        ? 'henPilot'
        : 'henSalute';
  }
}

function shed(p: Players, x: number, y: number, size: number, t: number) {
  const u = smoothStep(0.09, 0.55, t);
  const drift = size * (0.09 + 0.67 * u);
  const lift = size * (0.28 * Math.sin(u * Math.PI) - 0.5 * (t - 0.17));
  const fade = 1 - smoothStep(0.34, 0.73, t);
  p.print('bloodyQuill', x - drift, y - lift, size * 0.39, -3 * t, fade);
  p.print(
    'bloodyQuill',
    x + drift,
    y - lift * 1.26,
    size * 0.28,
    5 * t,
    fade,
    -1,
  );
}

// The hatch springs out of the cuff on recoil. A second kick brings the
// bird up over the rim just as she lets go of the right lever.
function recoil(clue: BootClue, t: number) {
  if (clue === 'trigger')
    return -0.24 * Math.sin(Math.min(1, t / 0.32) * Math.PI);
  if (clue === 'egg') return 0.13 * Math.cos(38 * t) * (1 - t);
  if (clue === 'pilot') return 0.12 * Math.sin(29 * (t - 0.33));
  return 0;
}

function beside({ x, w }: ArcadeShot, unit: number, radius: number) {
  const partner = x + (x > w * 0.5 ? -1 : 1) * unit * 0.978;
  return Math.max(radius, Math.min(w - radius, partner));
}

/** One piece of evidence pops out instead of the usual impact lettering. */
export function openHatch(
  cast: Players,
  shot: ArcadeShot,
  unit: number,
  clue: BootClue,
  age: number,
  reduced: boolean,
) {
  const { w, top, bottom } = shot;
  const t = reduced ? 0.73 : age;
  const jump = reduced ? 1 : smoothStep(0.02, 0.36, t);
  const arc = reduced ? 0 : Math.sin(jump * Math.PI);
  // Open on top of the cuff on a tall screen. A letterboxed phone has
  // no space there, but plenty beside the shoe for a shoulder and wing.
  const side = w > shot.h * 1.11;
  const size = Math.min(unit * 0.842, (bottom - top) * 0.666, 314);
  const radius = size * 0.57;
  const target = Math.max(
    top + radius,
    Math.min(bottom - radius, shot.y - unit * (side ? 0.646 : 1.483)),
  );
  const cuff = shot.y - unit * 0.66;
  const rail = side ? beside(shot, unit, radius) : w * 0.5;
  const x = (shot.x - unit * 0.16) * (1 - jump) + rail * jump;
  const y = cuff + (target - cuff) * jump - arc * unit * 0.13;
  const zoom = size * (0.19 + 0.81 * jump + 0.29 * arc);
  const angle = reduced ? 0 : -0.18 + 0.24 * Math.sin(t * 9) - 0.5 * arc;
  const squash = reduced ? 1 : 1 + recoil(clue, t) - 0.13 * arc;
  if (!reduced && (clue === 'cluck' || clue === 'pilot'))
    shed(cast, x, y, zoom, t);
  cast.print(cel(clue, t, cast.gentle), x, y, zoom, angle, 1, 1, squash);
}
