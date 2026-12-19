import type { BootClue } from '../acts/casting';
import { attemptCleared, eventObjective } from '../catalogue/crowd-goals';
import type { Players } from '../effects/gear/players';
import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import type { ArcadeShot } from './sightlines';

/** Use only goals and receipts present in this pose. A boss may have lost its
 * last tooth while the player still needs a ride or another bounce. */
export function clueAt(s: GameState) {
  const boot = s.bill?.boot;
  if (!boot || !s.boss || !s.wreck?.show?.stomp?.strike) return;
  const goal = eventObjective({ ...boot, contentVersion: s.contentVersion });
  return attemptCleared(s, goal) ? boot.clue : undefined;
}

function cel(clue: BootClue, t: number) {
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
      return t < 0.36 || (t > 0.53 && t < 0.61) ? 'henPilot' : 'henSalute';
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
  const size = Math.min(unit * 1.03, (bottom - top) * 0.73, 360);
  const radius = size * 0.57;
  const target = Math.max(
    top + radius,
    Math.min(bottom - radius, shot.y - unit * 0.96),
  );
  const cuff = shot.y - unit * 0.66;
  const x = (shot.x - unit * 0.16) * (1 - jump) + w * 0.5 * jump;
  const y = cuff + (target - cuff) * jump - arc * unit * 0.13;
  const zoom = size * (0.19 + 0.81 * jump + 0.29 * arc);
  const angle = reduced ? 0 : -0.18 + 0.24 * Math.sin(t * 9) - 0.5 * arc;
  const squash = reduced ? 1 : 1 + recoil(clue, t) - 0.13 * arc;
  if (!reduced && (clue === 'cluck' || clue === 'pilot'))
    shed(cast, x, y, zoom, t);
  cast.print(cel(clue, t), x, y, zoom, angle, 1, 1, squash);
}
