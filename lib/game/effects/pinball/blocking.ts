import type { Pinball } from '../../catalogue/crash-show';
import {
  RAIL,
  TABLE,
  cabinet,
  acrossRails,
  bankPosition,
  flightTime,
  pinballCue,
  railTime,
  rolling,
  serveAt,
} from '../../catalogue/encores/pinball';
import type { ArcadeShot } from '../../crew/sightlines';
import { elapsed, smoothStep } from '../../weather/clock';

/** Occupied corner when the boss broadcast has the other camera. */
export interface Inset {
  right: number;
  bottom: number;
}

// Wide phones can put both machines side by side. Tall ones stack them.
// Only the rails are allowed to get wider, not the ball or lettering.
function layout(screen: ArcadeShot, inset?: Inset) {
  const right = Math.min(screen.w * 0.495, screen.x - 38);
  let top = screen.top + 3,
    left = 4;
  if (inset) {
    const across = right - inset.right;
    const below = (screen.bottom - inset.bottom) * 1.8;
    if (across > Math.min(right * 0.57, below)) left = inset.right + 4;
    else top = inset.bottom + 3;
  }
  const height = Math.max(1, screen.bottom - top - 3);
  const sx = Math.max(0.01, Math.min(1.9, (right - left) / 292, height / 180));
  const sy = Math.min(sx, height / 324);
  const x = (left + right) * 0.5;
  const y = top + sy * 74 + (height - sy * 324) * 0.37;
  const print = Math.min(1.35, Math.max(1, 0.31 / sy));
  return { x, y, sx, sy, print };
}

/** A rewind includes only kicks, scores and transfers that actually happened. */
export function tablePose(
  screen: ArcadeShot,
  table: Pinball | undefined,
  time: number,
  still: boolean,
  inset?: Inset,
) {
  const clock = cabinet(table);
  if (!table || time < clock.enter || time >= clock.end) return;
  const serve = serveAt(time, table);
  const shot = table.shots.find((s) => s.turn === serve?.turn && s.at <= time);
  const aiming = table.auto ? undefined : pinballCue(table, time)?.shot;
  const pot = elapsed(time, shot?.potted);
  const spill = serve && !shot ? time - serve.close : -1;
  const turn = serve?.turn ?? 0;
  const motion = still ? 0 : 1;
  const travel = shot?.chain === 3 ? smoothStep(0.009, TABLE.trip, pot) : 0;
  const enter = smoothStep(clock.enter, clock.enter + 0.45, time);
  const fade = 1 - smoothStep(clock.end - 0.52, clock.end, time);
  return {
    screen,
    table,
    time,
    layout: layout(screen, inset),
    serve,
    turn,
    shot,
    aiming,
    spill,
    pot,
    travel,
    enter,
    fade,
    motion,
    side: serve?.side ?? 1,
    age: elapsed(time, shot?.at),
    punt: elapsed(time, table.puntAt),
  };
}

/** The same presentation clock drives glass, lights, teeth and trajectory. */
export type TablePose = NonNullable<ReturnType<typeof tablePose>>;

const chute = RAIL * 2 - 72;
const stain = 0.125;

function drop(u: number, side: number) {
  const root = rolling(0, side);
  return { x: acrossRails(-side * chute * u), y: root.y * u * u };
}

function splat(p: TablePose) {
  const age = p.spill;
  const impact = smoothStep(0.08, 0.177, age);
  const slide = smoothStep(0.21, 0.96, age);
  const edge = rolling(TABLE.roll, p.side);
  return {
    x: edge.x + p.side * (14 * smoothStep(0, 0.1, age) - 20 * impact),
    y: edge.y + Math.min(1, age / stain) * 16 + 24 * slide,
    angle:
      p.motion *
      p.side *
      ((TABLE.roll - 0.3) * 1.9 + 0.67 * impact + 0.23 * slide),
    size: 1 + impact * (0.48 + 0.54 * p.motion * (1 - slide)),
    splat: age >= stain,
  };
}

/** Hold the last directable point through a press. A miss flies into the
 * glass and slides down it instead of disappearing into the next serve. */
export function ballPose(p: TablePose) {
  const { serve, shot, side, pot, age, time, motion } = p;
  if (!serve || pot >= 0) return;
  if (p.spill >= 0) return splat(p);
  if (shot) {
    const u = Math.min(1, age / flightTime(shot));
    const pos = bankPosition(shot, u);
    const size =
      (1 + 0.13 * motion * Math.sin(Math.PI * u)) *
      (1 - smoothStep(0.68, 1, u));
    const spin =
      (shot.at - serve.start - 0.3) * 1.9 + u * (5.6 + 3 * shot.banks);
    return { ...pos, size, angle: motion * side * spin, splat: false };
  }
  const t = time - serve.start;
  if (t < 0 && serve.feed > 0) {
    const u = 1 + t / serve.feed;
    return {
      ...drop(u, side),
      size: smoothStep(0, 0.31, u),
      angle: motion * side * ((u - 1) * 5.5 - 0.57),
      splat: false,
    };
  }
  return {
    ...rolling(t, side),
    size: 1,
    angle: motion * side * (t - 0.3) * 1.9,
    splat: false,
  };
}

/** Each visible ricochet is locked to the same exact reflection as the bell. */
export function lastBank(p: TablePose) {
  const { shot, time, serve } = p;
  if (!serve || !p.motion) return;
  if (!shot) {
    const u = RAIL / chute;
    const age = time - serve.start + serve.feed * (1 - u);
    if (age >= 0 && age < 0.117) return { ...drop(u, p.side), age };
    return;
  }
  for (let i = shot.banks - 1; i >= 0; i--) {
    const at = railTime(shot, i),
      age = time - at;
    if (age >= 0 && age < 0.117)
      return { ...bankPosition(shot, (at - shot.at) / flightTime(shot)), age };
  }
  return undefined;
}

/** On a full house the smile flies to the patient, landing on the actual
 * extra punt. Keep the borrowed grin just below the locator and timer. */
export function smile(p: TablePose) {
  const { screen, layout: l, motion, travel, punt } = p;
  const fin = smoothStep(0.24, 0.49, punt);
  const hop = 4 * travel * (1 - travel) * motion;
  const reach = Math.min(
    95,
    screen.w * 0.145,
    (screen.bottom - screen.top) * 0.72,
    Math.max(38, screen.zoom * 88),
  );
  const y = Math.max(
    screen.top + reach * 0.5,
    Math.min(screen.y + reach * 0.31, screen.bottom - reach * 0.5),
  );
  const size = (1 + travel * (reach / (l.sy * 128) - 1)) * (1 - fin);
  const high = l.y + travel * (y - l.y);
  const lift = Math.min(64 * l.sy, high - screen.top - 63 * l.sy * size);
  return {
    x: (travel * (screen.x - l.x - reach * 0.17)) / l.sx,
    y: (high - l.y - lift * hop) / l.sy,
    size,
    tilt: motion * (travel * 6.12 + 0.03 * Math.sin(p.time * 18)),
  };
}
