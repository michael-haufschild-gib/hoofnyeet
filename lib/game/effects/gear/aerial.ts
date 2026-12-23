import type { Ability } from '../../catalogue/relics';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Stage } from './motion';
import type { Players } from './players';

interface Pose {
  x: number;
  y: number;
  t: number;
  r: number;
  a: number;
  bend: number;
  tick: number;
  front: Players;
  room: number;
}

type Gesture = (p: Players, pose: Pose) => void;

const pogo: Gesture = (p, { x, y, t, r, a, bend, front, room }) => {
  const extension = bend * Math.sin(t * 5.7 - 1.4);
  const length = r * (1.02 + extension * 0.49);
  const shoe = Math.min(r * 0.79, room * 1.06);
  const drop = Math.min(length, room - shoe * 0.62);
  const foot = y + drop;
  // A low flip plants the sole. Wind the coil against that fixed
  // contact until the rider and her hinge pass to the physical rig.
  const tilt = Number.isFinite(room) ? Math.atan2(drop / 5, r * 0.42) : 0.35;
  for (let i = 0; i < 5; i++) {
    const line = y + ((foot - y) * (i + 0.5)) / 5;
    const turn = i % 2 ? tilt : -tilt;
    p.strip(x, line, 0.47 * r, r * 0.137, turn, 0x481733, a);
    p.strip(x, line - 1, 0.42 * r, r * 0.066, turn, 0xaceeff, a);
  }
  front.print('sneaker', x, foot, shoe, 0.28 * extension * (drop / length), a);
};

const seat: Gesture = (p, { x, y, t, r, a, bend, front }) => {
  front.print('sneaker', x - 0.32 * r, y + r * 0.78, r * 0.78, -0.29, a);
  p.print(
    'helmet',
    x - t * r,
    y - r * (0.41 + bend * 0.89),
    r * 0.71,
    -6 * t,
    a,
  );
  p.print(
    'gear/eject',
    x - r * (0.43 + t * 0.55),
    y + t * t * r,
    r,
    0.4 - 3 * t,
    a,
  );
};

const geese: Gesture = (p, { x, y, t, r, a, tick, front }) => {
  for (let i = 0; i < 4; i++) {
    const u = (t + 0.24 * i) % 1;
    const height = (i % 2 ? -1 : 1) * (0.37 + 0.54 * u);
    const key = (tick + i) % 2 ? 'goose' : 'fireGoose';
    (i === 1 ? front : p).print(
      key,
      x + r * (1.42 - u * 2.96),
      y + r * height,
      r * (0.73 - u * 0.18),
      Math.cos(11 * t + i) * 0.23,
      a,
    );
  }
};

const haunt: Gesture = (p, { x, y, t, r, a }) => {
  for (let i = 1; i <= 4; i++) {
    p.print(
      i === 4 ? 'gear/ghost' : 'ghost-head',
      x - r * (0.54 + i * (0.32 + t * 0.12)),
      y - r * 0.22 * Math.sin(8 * t + i),
      r * 0.81,
      -0.1,
      a * (1.03 - i * 0.15),
      1,
      1 - i * 0.055,
    );
  }
};

const pocket: Gesture = (p, pose) => {
  const { x, y, t, r, a, bend } = pose;
  p.print('gear/blackhole', x, y, r * (1.54 + 1.63 * bend), -6 * t, a * 0.89);
  for (let i = 0; i < 5; i++) {
    const l = i * 1.256 + 7 * t;
    const d = r * (1.76 - t * 1.45);
    (i % 2 ? p : pose.front).print(
      i % 2 ? 'eye' : 'tooth',
      x + d * Math.cos(l),
      y + 0.58 * d * Math.sin(l),
      r * 0.31 * (1 - t),
      -l,
      a,
    );
  }
};

const charge: Gesture = (p, { x, y, t, r, a, front }) => {
  front.print(
    'gear/dynamite',
    x - r * (0.85 + t),
    y + t * t * r,
    r * (0.95 - 0.54 * t),
    -7 * t,
    a,
  );
  if (t < 0.2) return;
  for (let i = 0; i < 7; i++) {
    const u = (t - 0.2) * 1.25;
    const angle = i * 2.39;
    const d = r * u * 1.13;
    const tint = i % 2 ? 0xff481b : 0xffed5b;
    p.print(
      'splat',
      x - r * 0.88 - d * (0.67 + Math.cos(angle)),
      y + Math.sin(angle) * d,
      r * (0.57 * u + 0.32),
      angle,
      a * 0.92,
      1,
      1,
      tint,
    );
  }
};

const gums: Gesture = (p, { x, y, t, r, a, front }) => {
  const open = Math.abs(Math.sin(t * 9.42));
  const bite = x + r * (0.89 + 0.48 * (1 - open));
  p.print(
    'upperPlate',
    bite,
    y - r * (0.28 + 0.46 * open),
    r * 1.23,
    -0.24 * open,
    a,
  );
  front.print(
    'lowerPlate',
    bite,
    y + r * (0.36 + 0.41 * open),
    r * 1.18,
    0.21 * open,
    a,
  );
  if (t > 0.3) p.print('tooth', bite + r * t, y - r * t, r * 0.32, -8 * t, a);
};

const mime: Gesture = (p, { x, y, t, r, a, bend }) => {
  for (const sign of [-1, 1]) {
    const x1 = x + sign * bend * r * 1.34;
    const dye = sign === 1 ? 0x23f4ff : 0xff3284;
    p.print('torso', x1, y, r * 0.92, sign * t * 6, a * 0.74, 1, 1, dye);
    p.print(
      'surprisedHead',
      x1 + r * 0.49,
      y - r * 0.24,
      r * 0.71,
      -sign * t * 5,
      a,
      1,
      1,
      dye,
    );
  }
};

const whirl: Gesture = (p, { x, y, t, r, a, front }) => {
  for (let i = 0; i < 5; i++) {
    const theta = i * 1.26 + 10 * t;
    const z = Math.cos(theta);
    (i === 3 || z < -0.75 ? front : p).print(
      i === 3 ? 'quack' : 'swimring',
      x + z * r * 1.18,
      y + Math.sin(theta) * r * 0.45 + r * (i - 2) * 0.35,
      r * (0.53 + 0.19 * z),
      theta * 0.29,
      a,
    );
  }
};

const mirror: Gesture = (p, { x, y, t, r, a, tick, front }) => {
  front.print('glitterBall', x - r * 0.22, y - r * 0.96, r * 0.88, t * 4, a);
  for (let i = 0; i < 6; i++) {
    const d = t * 4 + (i * Math.PI) / 3;
    p.print(
      i % 2 ? 'vinyl' : 'quaver',
      x + Math.cos(d) * r,
      y + Math.sin(d) * r * 0.9,
      r * 0.39,
      t * 11 + tick,
      a,
    );
  }
};

const lick: Gesture = (p, { x, y, r, a, t, bend, front }) => {
  const where = x + r * (0.93 + 1.52 * bend);
  const tip = y - r * (0.18 + 0.47 * Math.sin(t * 6.2));
  const off = Math.atan2(tip - y, where - x);
  const w = Math.hypot(tip - y, where - x);
  const mid = (x + where) * 0.5,
    h = (y + tip) * 0.5;
  p.strip(mid, h, w, 0.179 * r, off, 0x5b1031, a);
  p.strip(mid, h, w, 0.123 * r, off, 0xfe4e7e, a);
  p.print('heart', where, tip, r * 0.39, t * 5, a);
  front.print('gear/frog', x + 0.72 * r, y + 0.35 * r, r * 0.84, -0.11, a);
};

const hook: Gesture = (p, { x, y, t, r, a, bend, front }) => {
  const punch = Math.sin(t * 9) * bend;
  p.print(
    'gear/cod',
    x - r * (1.17 - 0.35 * punch),
    y + 0.26 * r * punch,
    r,
    -0.43 * punch,
    a,
  );
  front.print(
    'haymaker',
    x + r * (0.97 + 1.01 * Math.abs(punch)),
    y + (0.32 - 0.53 * punch) * r,
    r * 0.93,
    -0.6 * punch,
    a,
    -1,
  );
};

const gestures: Record<Ability, Gesture> = {
  eject: seat,
  spring: pogo,
  dynamite: charge,
  honk: geese,
  blackhole: pocket,
  ghost: haunt,
  disco: mirror,
  dentures: gums,
  frog: lick,
  carbon: mime,
  flush: whirl,
  cod: hook,
};

// Finish the gag over the last few frames of descent. Duration follows
// velocity so the close-up clears the road just as the body takes over.
function putAway(s: GameState) {
  if ((s.contentVersion ?? 0) < 11 || s.vy <= 0) return 1;
  return smoothStep(0, Math.max(14, Math.min(70, s.vy * 0.16)), -s.y);
}

/** Pose the active trick on both sides of the rider in logical screen pixels. */
export function stuntArt(
  p: Players,
  front: Players,
  d: Stage,
  s: GameState,
  reduced: boolean,
  road: number,
) {
  const { x, y } = d.s;
  const room = (s.contentVersion ?? 0) >= 11 ? Math.max(0, road - y) : Infinity;
  const t = reduced ? 0.46 : s.flipProgress;
  const r = Math.min(155, Math.max(56, Math.min(d.size, d.near * 1.99)));
  const a = smoothStep(0, 0.08, t) * (1 - smoothStep(0.74, 1, t)) * putAway(s);
  if (reduced) p.print('gear/' + s.ability, x - r, y, r * 0.78, 0, a);
  else
    gestures[s.ability](p, {
      x,
      y,
      r,
      t,
      a,
      room,
      front,
      tick: s.flips,
      bend: Math.sin(t * Math.PI),
    });
  if (room > r * 2.4) return;
  const span = Math.max(p.reach(y), front.reach(y));
  if (span <= room) return;
  p.fold(x, y, room / span);
  front.fold(x, y, room / span);
}
