import { crossing, footprint, toe } from '../../acts/crossing';
import { TRACK, type GameState } from '../../game-state';
import { noise } from '../../catalogue/escalation';
import type { Players } from '../gear/players';
import { wings } from './turn';
import { smoothStep } from '../../weather/clock';

const meals = [
  ['piglet', 'sausage', 'porkchop'],
  ['brainRunner', 'knot', 'brain'],
  ['panicWool', 'splinter', 'pancake'],
  ['heartPilot', 'heart', 'bloodshot'],
  ['panicEgg', 'optic', 'eyeball'],
  ['angrySteak', 'drumstick', 'bone'],
] as const;

function lunch(seed: number, i: number) {
  const offset = Math.floor(noise(seed, 288) * meals.length);
  const draw = 1 + Math.floor(noise(seed, 877) * (meals.length - 2));
  const jump = draw > 2 ? draw + 1 : draw;
  return meals[(offset + i * jump) % meals.length] ?? meals[0];
}

function dash(
  p: Players,
  x: number,
  floor: number,
  z: number,
  t: number,
  key: string,
) {
  const gallop = Math.sin(28 * t);
  const up = Math.abs(gallop);
  const size = 74 * z;
  const hop = size * up * 0.21;
  const y = floor - hop - size * 0.51;
  const panic = smoothStep(-0.48, -0.13, t);
  for (const side of [-1, 1])
    p.print(
      'panicEgg',
      x + size * 0.21 * side,
      floor - z * 10 - hop * (1 + gallop * side),
      20 * z,
      side * gallop,
      1,
      side,
      0.7,
    );
  p.print(
    key,
    x,
    y,
    size * (0.89 + panic * 0.31),
    0.26 * gallop + 0.17 * panic,
    1,
    -1,
    0.87 + 0.23 * up,
  );
  for (let i = 0; i < 3; i++) {
    const v = (2.36 * (t + 10) + i / 3) % 1;
    // White speed lines before the impact. The skid and red drops
    // only start when the hoof reaches this runner.
    p.strip(
      x + (0.54 + v) * size,
      y - size * (i - 1) * 0.19,
      size * (0.11 + 0.48 * v),
      3.6 * z,
      -0.1,
      0xfff7cc,
      panic * (1 - v),
    );
  }
}

function skid(
  p: Players,
  x: number,
  y: number,
  size: number,
  t: number,
  key: string,
) {
  const flat = smoothStep(0, 0.12, t);
  const drag = smoothStep(0, 0.56, t);
  const u = Math.min(t, 0.96);
  const recoil = smoothStep(0.018, 0.21, t);
  const trail = x - size * (0.19 + 1.15 * recoil);
  p.print(
    'skidmark',
    trail + size * 0.24 * drag,
    y,
    size * (0.56 + 0.57 * drag),
    0,
    1,
    1,
    0.43,
  );
  p.print(
    'clot',
    trail,
    y - 0.057 * size,
    size * (0.47 + 0.69 * recoil),
    0.04,
    1,
    1,
    0.49,
  );
  p.print(
    key,
    trail + size * 0.42 * drag,
    y - size * (0.37 - 0.26 * flat),
    size * (1 - 0.33 * flat),
    0.16 * u,
    1,
    -1,
    1 - 0.64 * flat,
  );
  p.print(
    'bloodCrown',
    trail - size * 0.73 * recoil,
    y - size * (0.08 + 0.67 * recoil),
    size * (0.28 + 1.9 * recoil),
    -0.43,
    1 - smoothStep(0.2, 0.55, t),
  );
}

// Follow the same face through the impact. It peels off the road behind
// the back hoof, leaving a flattened lunch and a little trail of meat.
function ejected(
  p: Players,
  key: string,
  x: number,
  floor: number,
  z: number,
  t: number,
  heaven: boolean,
) {
  const pop = smoothStep(0.07, 0.42, t);
  const lift = heaven ? 267 * t : Math.max(0, 528 * t - 505 * t * t);
  const cx = x - z * (91 * smoothStep(0.02, 0.26, t) + t * 33);
  const y = floor - z * (lift + 19);
  const alpha = pop * (1 - smoothStep(0.87, 1.3, t));
  const size = z * (36 + 44 * pop);
  if (heaven) wings(p, key, cx, y, size, t, alpha);
  else p.print(key, cx, y, size, -t * 9.7, alpha, -1, 0.31 + 0.45 * pop);
}

function substitute(p: Players, key: string) {
  return p.art[key] ? key : 'heart';
}

function hash(
  p: Players,
  x: number,
  y: number,
  z: number,
  t: number,
  key: string,
  seed: number,
  wet = 'droplet',
) {
  const all = Math.ceil(10 + 12 * p.density);
  const n = wet === 'droplet' ? all : all / 2;
  for (let i = 0; i < n; i++) {
    const r = noise(seed, 390 + i);
    const side = noise(seed, i) * 2 - 1;
    const u = t * (0.88 + 0.46 * r);
    const dx = (side * 210 - 107) * u;
    const dy = u * (459 * u - 190 - 285 * r);
    const ink = i % 4 === 0 ? key : i % 4 === 1 ? 'tooth' : wet;
    const fade = 1 - smoothStep(0.7, 1.3, t);
    const scale = z * (i % 4 === 0 ? 24 + 37 * r : 11 + 19 * r);
    p.print(
      ink,
      x + z * dx,
      y + z * Math.min(-4, dy),
      scale,
      u * (5 + i),
      fade,
      1,
      0.8 + 0.55 * r,
    );
  }
}

/** Hits follow the actual front hoof on the road, at any gallop speed.
 * The last stretch belongs to the painted launch line. */
export function breakfast(
  back: Players,
  s: GameState,
  left: number,
  ground: number,
  z: number,
) {
  const stride = s.x + toe;
  const planted = footprint(s);
  const waiting = s.firstRun ? -0.5 + Math.sin(s.time * 7) * 0.1 : undefined;
  for (let i = 0; i < 2; i++) {
    const line = crossing(s.seed, i);
    const t = (stride - line) / 257;
    if (t < -1.69 || t > 1.35) continue;
    const x = left + line * z;
    const [who, loose, flat] = lunch(s.seed, i);
    if (planted < line)
      dash(back, x - t * 41 * z, ground, z, waiting ?? t, who);
    else {
      const jet = x - 113 * z * smoothStep(0, 0.19, t);
      skid(back, x, ground, 76 * z, t, flat);
      hash(
        back,
        jet,
        ground - 13 * z,
        z,
        t,
        substitute(back, loose),
        s.seed ^ i,
      );
      ejected(back, who, x, ground, z, t, i === (s.seed & 1));
    }
  }
}

/** The spring has a second passenger. The bed squeezes the juice out as
 * it compresses, then ejects the mangled rest with the departing feet. */
export function bedSplash(
  p: Players,
  s: GameState,
  left: number,
  ground: number,
  z: number,
) {
  const age =
    s.phase === 'flight' ? s.phaseTime + TRACK.compressionTime : s.phaseTime;
  if (s.phase === 'runup' && TRACK.trampoline - s.x > 414) return;
  if (s.phase === 'flight' && age > 1.38) return;
  const x = left + TRACK.trampoline * z;
  const y = ground + (s.phase === 'compression' ? s.y : TRACK.surface) * z;
  const who = lunch(s.seed, 2);
  const point = p.art[who[1]] ? who[1] : 'bloodshot';
  const rim = x + z * 65;
  if (s.phase === 'approach' || s.phase === 'runup') {
    dash(p, rim, y, z, -0.28 + 0.18 * Math.sin(4.6 * s.time), who[0]);
    return;
  }
  const u = smoothStep(0, 0.19, age);
  const alpha = 1 - smoothStep(0.46, 1.18, age);
  p.print(who[2], x, y - 10 * z, 104 * z, 0, alpha, 1, 1 - 0.68 * u);
  // The unfortunate passenger gets fired out of the far side of the jaw.
  const slingshot = smoothStep(0, 0.21, age);
  const px = rim + z * (121 * slingshot + 95 * age);
  const py = y - z * (33 + Math.min(206, 220 * age + 83 * slingshot));
  hash(p, px, y, z, age, point, s.seed + 283, 'tooth');
  p.print(
    who[0],
    px,
    py,
    86 * z,
    age * 8.7,
    alpha,
    1,
    1 - 0.73 * Math.sin(slingshot * Math.PI),
  );
}
