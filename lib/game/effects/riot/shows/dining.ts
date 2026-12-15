import { smoothStep } from '../../../weather/clock';
import { type Action, type Scene, link, socket } from '../scene';

function fan(d: Scene, goods: string[], n: number) {
  const { x, y, r, t, alpha, front } = d;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const u = Math.min(1, t * (0.94 + 0.26 * Math.sin(a)));
    const key = goods[i % goods.length];
    if (key)
      front.print(
        key,
        x + r * Math.cos(a) * u * 1.46,
        y + r * u * (1.62 * u - 1.67 + 0.481 * Math.sin(a)),
        r * (0.256 + 0.16 * Math.cos(3 * a)),
        a + u * (i + 6),
        alpha * (1 - u * u),
      );
  }
}

/** There go the good dishes. */
export const carte: Action = (d) =>
  fan(d, ['platter', 'donut', 'cheese', 'teeth'], 11);
/** The yolk jumps on the second frying pan strike. */
export const press: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { alpha, front, r, t } = d;
  front.print(
    'splat',
    p.x,
    p.y,
    r * (0.61 + 0.47 * t),
    0,
    alpha,
    1,
    0.66,
    0xffca2f,
  );
  front.print(
    'panicEgg',
    p.x + r * (t - 0.09),
    p.y - r * Math.sin(t * 2.91),
    r * (0.76 - 0.446 * t),
    9 * t,
    alpha,
  );
};

/** A crank turns on the mill, a pink squiggle emerges at the opposite end. */
export const crank: Action = (d) => {
  const m = socket(d);
  if (!m) return;
  const { age, alpha, front } = d;
  const phi = age * 21;
  const x = m.x + m.w * 0.326,
    y = m.y;
  const dx = 0.19 * m.w * Math.sin(phi),
    dy = 0.21 * m.h * Math.cos(phi);
  link(front, x, y, dx, dy, m.w * 0.068, 0x401232, alpha);
  link(front, x, y, dx, dy, m.w * 0.038, 0xf6bc24, alpha);
  front.print('bone', x + dx, y + dy, m.w * 0.316, phi + 0.61, alpha);
};

/** The cheese melts with actual holes in it. */
export const fondue: Action = (d) => {
  const p = socket(d) ?? d;
  d.lights.paint(d, 'sauce', p.x, p.y + d.r * 0.205, d.r * 0.862);
};
/** The new sheep gets a cheese hat. */
export const curds: Action = (d) => {
  const { r, t, age, front, alpha } = d;
  const p = socket(d);
  if (!p) return;
  front.print(
    'cheese',
    p.x,
    p.y - r * 0.35,
    r * 0.67,
    -0.11 + 0.08 * Math.cos(age * 9),
    alpha,
  );
  for (let i = 0; i < 7; i++) {
    const a = age * 7 + i * 0.8976;
    front.print(
      'cheese',
      p.x + r * 0.71 * Math.cos(a),
      p.y + r * 0.61 * Math.sin(a),
      r * 0.29 * (1 - t),
      -a,
      alpha,
    );
  }
};
/** A spectre of its former loaf. */
export const retoast: Action = (d) => {
  const s = socket(d);
  if (!s) return;
  const { age, r, t, alpha, front } = d;
  front.print(
    'ghost',
    s.x + Math.sin(age * 13) * r * 0.09,
    s.y - t * r * 0.791,
    r * 0.769,
    age * 0.417,
    alpha * 0.67,
  );
  front.print('splat', s.x, s.y, r * 0.48, age, alpha * 0.61, 1, 1, 0xffd318);
};

/** A dapper gherkin twirls into two opposing dome lids. */
export const pickleDance: Action = (d) => {
  const { x, y, age, r, alpha, front } = d;
  const jump = Math.abs(Math.sin(age * 11));
  const step = Math.sin(age * 9);
  const close = smoothStep(0.538, 0.966, age);
  const fade = alpha * (1 - smoothStep(0.927, 1.02, age));
  const px = x + r * step * 0.223 * (1 - close),
    py = y - r * (0.58 + 0.164 * jump);
  front.print(
    'pickle',
    px,
    py,
    r * 1.04,
    step * 0.28,
    fade,
    Math.cos(age * 8) > 0.04 ? 1 : -1,
    0.91 + 0.12 * jump,
  );
  for (const side of [-1, 1]) {
    const sideX = x + side * r * (1.65 - 1.37 * close);
    front.print(
      'platter',
      sideX,
      y - r * (0.56 + 0.09 * side),
      r * 0.876,
      -side * 1.571,
      fade * close,
    );
    front.print(
      'quaver',
      x + side * r * 0.579,
      y - r * (0.85 + 0.53 * jump),
      r * 0.231,
      step * 0.42,
      fade,
    );
  }
};
/** A cross-section of the pickle brines the audience. */
export const brine: Action = (d) => {
  d.lights.paint(d, 'foam', d.x, d.y, d.r * 0.94);
  fan(d, ['sourTrio', 'droplet', 'splat', 'ribbon'], 9);
};

/** A mouth comes down from above to judge the bite. */
export const taste: Action = (d) => {
  const fork = socket(d);
  if (!fork) return;
  const { front, alpha, r, t } = d;
  front.print(
    'carnivore',
    fork.x,
    fork.y - r * (0.56 - 0.672 * Math.sin(t * 3.14)),
    r * 1.41,
    0.096,
    alpha,
    1,
    1 - 0.27 * Math.sin(t * 3.14),
  );
};
/** A continuous red jet starts at the actual squeeze bottle. */
export const rodeo: Action = (d) => {
  const rider = socket(d);
  if (!rider) return;
  const { r, t, front, alpha } = d;
  const x = rider.x - rider.w * 0.396;
  const y = rider.y + rider.h * 0.346;
  const applied = d.lights.paint(d, 'sauce', x - r * 0.773, y, r * 0.911, 1);
  if (!applied)
    link(front, x, y, -r * 1.32, r * 0.39, r * 0.144, 0xe8183d, alpha);
  for (let i = 0; i < 6; i++) {
    const u = (t * 2.34 + i / 6) % 1;
    front.print(
      'droplet',
      x - r * 1.78 * u,
      y + r * u * (u * 1.256 - 0.64),
      r * 0.211,
      u * 2 - 1.4,
      alpha,
    );
  }
};

/** A row of candles sparks from left to right. */
export const wish: Action = (d) => {
  const cake = socket(d);
  if (!cake) return;
  const { alpha, front, r, t, age } = d;
  for (let i = -2; i <= 2; i++) {
    if (t < 0.086 * (i + 2)) continue;
    const x = cake.x + i * r * 0.157;
    const y = cake.y - 0.51 * r;
    front.strip(x, y, r * 0.073, r * 0.32, 0.015, 0x5d1b3e, alpha);
    front.strip(x, y, r * 0.051, r * 0.315, 0.015, 0x66fdfb, alpha);
    front.print(
      'droplet',
      x,
      y - r * 0.262,
      r * (0.19 + 0.055 * Math.cos(age * 22 + i)),
      0.126,
      alpha,
      1,
      0.91,
      0xffce32,
    );
    d.lights.paint(d, 'fire', x, y - r * 0.29, r * 0.234);
  }
};

function supper(d: Scene, side: number) {
  const { age, r, x, y, alpha, front } = d;
  const lid = smoothStep(0.512, 0.71, age);
  const bite = smoothStep(0.88, 1.116, age);
  const dx = side * r * (0.825 - 0.72 * bite);
  const lift = side === d.cue.facing ? lid : 0;
  const fade = alpha * (1 - smoothStep(1.071, 1.134, age));
  if (lift > 0)
    front.print(
      'jaws',
      x + dx,
      y - r * (0.38 + 0.19 * bite),
      r * (0.93 + 0.42 * bite),
      -0.41 * side,
      fade,
      -side,
    );
  front.print(
    'platter',
    x + dx,
    y - r * (0.396 + 1.546 * lift),
    r * 1.026,
    lift * 3 * side,
    fade,
  );
}

/** The waiter guesses which lid is safe. */
export const amuse: Action = (d) => {
  const { age, r, x, y, front, alpha } = d;
  const fade = 1 - smoothStep(1.089, 1.14, age);
  const suspense = Math.sin(14 * age);
  front.print(
    'octoChef',
    x + r * 0.145 * suspense,
    y - r * (0.651 + 0.03 * suspense),
    r * 1.19,
    suspense * 0.103,
    alpha * fade,
  );
  supper(d, 1);
  supper(d, -1);
};
