import { noise } from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { WING } from '../opera/chorus';
import { survivor } from '../sky/cast';
import type { Act } from './props';
import { USHERS } from './ink';
import { onGlass } from './bloodbath';

function accidentLevel(tall: boolean, i: number) {
  if (tall) return i > 2 ? 0.45 : 0.24;
  return i > 2 ? 0.64 : 0.54;
}

function reaction(age: number) {
  if (age >= 0.029) return 2;
  return age > -0.36 ? 1 : 0;
}

function openingWing(seed: number) {
  return noise(seed, 804) > 0.5 ? 1 : -1;
}

/** Alternate the focal wing. Once the late singer is taking a breath,
 * leave her headroom and lower the accident to the other side. */
export function promenade(a: Act, shot: ArcadeShot, s: GameState, i: number) {
  const tall = shot.w < shot.h;
  const wing = openingWing(s.seed);
  const side = i > 2 ? WING : i % 2 === 0 ? wing : -wing;
  const height = shot.bottom - shot.top;
  const size = Math.min(
    387,
    shot.w * (tall ? 0.408 : 0.261),
    height * (i > 2 ? 0.55 : 0.66),
  );
  a.side = side;
  a.size = size;
  a.x = side === 1 ? shot.w - size * 0.626 : size * 0.626;
  const level = accidentLevel(tall, i);
  a.y = shot.top + height * level + (noise(a.seed, 733) - 0.5) * size * 0.17;
  return a;
}

/** A single survivor keeps the same two wings from takeoff through the chorus. */
export function wings(
  p: Players,
  part: string,
  x: number,
  y: number,
  size: number,
  turn: number,
  alpha: number,
) {
  const flap = Math.sin(turn * 18);
  for (const side of [-1, 1]) {
    p.print(
      side < 0 ? 'porkchopWing' : 'quackWing',
      x + size * 0.39 * side,
      y + size * 0.16 * flap,
      size * 0.63,
      side * (0.25 + 0.87 * flap),
      alpha,
      side,
    );
  }
  p.print(
    part,
    x,
    y,
    size,
    Math.sin(turn * 11) * 0.18,
    alpha,
    1,
    1 + 0.12 * flap,
  );
}

/** The passenger who rode the flying fuse launches out of the blast.
 * The landing doesn't roll a second set of dice for the survivor. */
export function castaway(
  p: Players,
  shot: ArcadeShot,
  w: CrashFrame,
  seed: number,
) {
  const t = w.time;
  if (t > 1.69) return;
  const size = Math.min(shot.w, shot.h) * 0.258;
  const side = -openingWing(seed);
  const drift = 1 - (1 - Math.min(1, t / 0.98)) ** 2;
  const x =
    shot.x +
    (shot.w * (0.5 + side * 0.34) - shot.x) * drift +
    side * size * 0.38 * Math.sin(t * 5);
  const y =
    shot.y +
    (shot.top + 0.21 * (shot.bottom - shot.top) - shot.y) * drift -
    size * 0.79 * Math.sin(drift * Math.PI);
  const swell = 0.58 + Math.sin(Math.min(t / 1.4, 1) * Math.PI) * 0.61;
  const pop = smoothStep(0.94, 1.69, t);
  const length = size * swell;
  const fade = onGlass(shot, x, y, length, 1 - pop);
  if (t < 0.51) {
    const air = smoothStep(0.12, 0.51, t);
    for (const sign of [-1, 1]) {
      p.print(
        'muleJet',
        shot.x + size * 1.24 * air * sign,
        shot.y - size * 0.83 * air,
        size * 1.13,
        sign * 0.83,
        1 - air,
        sign,
      );
    }
    p.print(
      'tnt',
      x,
      y + length * 0.37,
      size * 0.86,
      t * 4 * side,
      fade * (1 - air),
    );
  }
  wings(
    p,
    survivor(seed, p.gentle),
    x + side * pop * size * 1.74,
    y + pop * size,
    length,
    t,
    fade,
  );
}

/** The two patrons recur for the last course. */
export function witness(seed: number, i: number) {
  const initial = Math.floor(noise(seed, 532) * USHERS.length);
  const jump = 1 + Math.floor(noise(seed, 107) * (USHERS.length - 1));
  return USHERS[(initial + (i === 1 ? 0 : jump)) % USHERS.length] ?? 'chef';
}

function helping(
  p: Players,
  a: Act,
  x: number,
  y: number,
  s: number,
  food: string,
) {
  const t = a.t;
  if (t <= 0 || t >= 0.71) return;
  const u = Math.min(1, t / 0.63);
  const hop = Math.sin(u * Math.PI);
  const xx = a.x + (x - a.x) * u;
  const yy = a.y + (y - a.y) * u - s * 0.86 * hop;
  const size = s * (0.25 + 0.26 * hop);
  p.print(food, xx, yy, size, 7.41 * u * a.side, 1 - smoothStep(0.58, 0.71, t));
  for (let i = 1; i <= 6; i++) {
    const v = u - 0.035 * i;
    if (v < 0) break;
    p.print(
      i % 3 === 0 ? 'sausage' : 'droplet',
      a.x + (x - a.x) * v,
      a.y + (y - a.y) * v - s * (0.86 - 0.029 * i) * Math.sin(v * Math.PI),
      size * (0.39 - 0.046 * i),
      a.side * 6 * v,
      1 - smoothStep(0.56, 0.71, t),
    );
  }
}

/** The audience catches a piece of the last accident, absorbs the
 * recoil and turns it into a scarf, a roast, a topping or a new mess. */
export function catchMe(
  p: Players,
  shot: ArcadeShot,
  a: Act,
  seed: number,
  i: number,
) {
  if (i !== 1 && i !== 3) return;
  const who = witness(seed, i);
  if (p.gentle || !p.art[who + '-0']) return;
  const tall = shot.w < shot.h;
  const side = a.side;
  const approach = smoothStep(0.12, 0.72, a.age);
  const age = a.t - 0.62;
  const receive = smoothStep(-0.36, -0.014, age);
  const squash = Math.max(0, Math.sin(Math.min(Math.PI, age * 17.5)));
  const exit = smoothStep(0.34, 0.56, age);
  const size =
    a.size *
    (1.05 + 0.14 * receive + 0.23 * smoothStep(0.02, 0.25, age)) *
    (i === 3 ? 0.89 : 1);
  const dx = shot.w * (tall ? 0.231 : 0.149);
  const x =
    (side > 0 ? dx : shot.w - dx) +
    side *
      size *
      (0.093 * receive - 0.75 * (1 - approach) - 0.34 * squash - 0.73 * exit);
  const y =
    shot.top +
    (shot.bottom - shot.top) * (i === 3 ? 0.69 : accidentLevel(tall, 1)) +
    size * (0.36 * (1 - approach) + 0.075 * Math.sin(a.age * 8) + 0.63 * exit);
  const take = reaction(age);
  const angle =
    side *
    (0.16 * Math.sin(a.age * 8) + 0.22 * receive - 0.53 * squash + 0.56 * exit);
  const alpha = approach * (1 - exit);
  p.print(
    who + '-' + take,
    x,
    y,
    size,
    angle,
    alpha,
    side,
    1 - 0.21 * squash + 0.075 * Math.cos(12 * age),
  );
  helping(
    p,
    a,
    x + size * 0.22 * side,
    y,
    size,
    i === 1 ? survivor(seed, false) : 'knot',
  );
  if (age > 0.01) spit(p, x, y, age, side, size, alpha, who);
}

function spit(
  p: Players,
  x: number,
  y: number,
  t: number,
  side: number,
  s: number,
  fade: number,
  who: string,
) {
  const food =
    who === 'granny' ? 'gutLoop' : who === 'bandit' ? 'drumstick' : 'optic';
  const n = Math.round(5 + 6 * p.density);
  for (let i = 0; i < n; i++) {
    const v = 0.7 + noise(713, i) * 1.42;
    const r = 2.21 * t * v;
    const a = i * 2.399;
    const dx = side * (0.18 + r * (0.53 + Math.cos(a))) * s;
    const dy = s * (t * (2.7 * t - 1.1) + r * Math.sin(a));
    p.print(
      i % 4 === 0 ? food : 'droplet',
      x + dx,
      y + dy,
      s * (i % 4 === 0 ? 0.26 : 0.11),
      t * (7 + i),
      fade,
    );
  }
}
