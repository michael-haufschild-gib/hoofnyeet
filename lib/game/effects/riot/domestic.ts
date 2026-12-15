import { noise } from '../../catalogue/escalation';
import { type Action, link, socket } from './scene';

/** The porthole develops a whirlpool of its own. */
export const rinse: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, age, front, alpha } = d;
  d.lights.paint(d, 'foam', p.x, p.y - r * 0.27, r * 1.31);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 - age * 21;
    const x = p.x + Math.cos(a) * r * 0.28;
    const y = p.y + Math.sin(a) * r * 0.28;
    front.strip(x, y, 0.12 * r, 0.048 * r, a + 1.42, 0xf1fffd, alpha);
  }
};

/** A line tied to the two or three *actual* clothes, with swinging pegs. */
export const peg: Action = (d) => {
  const { back, r, alpha } = d;
  for (let i = 1; i < d.cue.sockets.length; i++) {
    const p = socket(d, i - 1),
      q = socket(d, i);
    if (!p || !q) continue;
    const dx = q.x - p.x;
    const y = p.y - p.h * 0.34;
    const dy = q.y - q.h * 0.34 - y;
    link(back, p.x, y, dx, dy, r * 0.048, 0x551540, alpha);
    link(back, p.x, y, dx, dy, r * 0.026, 0xffdb94, alpha);
    for (const u of [0.21, 0.77]) {
      const x = p.x + dx * u,
        h = y + dy * u;
      const turn = Math.sin(d.age * 13 + i) * 0.72 + 1.6;
      back.strip(x, h, r * 0.2, r * 0.077, turn, 0x632139, alpha);
      back.strip(x, h, r * 0.17, r * 0.049, turn, 0xffdf68, alpha);
    }
  }
};

/** Rotating crumbs disappear down a striped hose, large ones first. */
export const suction: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, age, front, alpha } = d;
  for (let i = 0; i < 12; i++) {
    const u = 1 - ((i * 0.183 + age * 2.22) % 1),
      a = age * 22 + i * 1.7;
    const x = p.x - r * (0.3 + 1.57 * u);
    const y = p.y - r * (0.18 + u * 0.57 * Math.sin(a));
    front.print(
      i % 4 ? 'tooth' : 'bone',
      x,
      y,
      r * (0.04 + u * 0.13),
      a,
      alpha * (1 - u * u),
    );
  }
};

/** The poodle's pompoms keep spinning after it has lost its coat. */
export const lint: Action = (d) => {
  const { r, t, x, y, back, alpha } = d;
  d.lights.paint(d, 'foam', x, y - r * 0.26, r * 1.24, 1);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.41;
    const rad = r * (0.3 + t * 1.1);
    back.print(
      'frosty',
      x + Math.cos(a) * rad,
      y + Math.sin(a) * rad - r * t,
      r * (0.19 + t * 0.16),
      a + 7 * t,
      alpha,
    );
  }
};

/** Boiling water and a small convoy of lost socks. */
export const starch: Action = (d) => {
  const iron = socket(d);
  if (!iron) return;
  d.lights.paint(d, 'foam', iron.x, iron.y - d.r * 0.71, d.r * 1.06, 1);
  for (let i = 0; i < 5; i++) {
    const u = (i * 0.2 + d.t) % 1;
    d.back.print(
      'sneaker',
      iron.x + d.r * u,
      iron.y - d.r * u * 1.36,
      d.r * (0.35 - u * 0.11),
      u * 8,
      d.alpha * (1 - u),
    );
  }
};

/** The dry cleaner's ticket survives. */
export const pleats: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  d.front.print(
    'stamp',
    p.x - d.r * 0.31,
    p.y - d.r * 0.25,
    d.r * 0.48,
    -d.t + 0.47,
    d.alpha,
  );
};

/** Pour in a parabolic arc from the moving spout. The liquid continues
 * on its course even if the cup heads off in another direction. */
export const brew: Action = (d) => {
  const pot = socket(d);
  if (!pot) return;
  const { alpha, r, t, front, age } = d;
  const n = pot.angle + 0.29;
  const x = pot.x - 0.56 * r * Math.cos(n),
    y = pot.y - 0.56 * r * Math.sin(n);
  for (let i = 0; i < 15; i++) {
    const u = (age * 2.37 + i / 15) % 1;
    if (u > t * 3.6) continue;
    const xx = x - u * r * 0.79,
      yy = y + r * (u * u * 1.72 - u * 0.42);
    const angle = Math.atan2(u * 3.44 - 0.42, -0.79);
    front.strip(
      xx,
      yy,
      r * (0.09 + 0.22 * u),
      r * (0.13 - u * 0.081),
      angle,
      0xb53113,
      alpha,
    );
    front.strip(
      xx,
      yy - r * 0.019,
      r * (0.07 + 0.2 * u),
      r * 0.026,
      angle,
      0xffe667,
      alpha,
    );
  }
};

/** Jet wash out of the left drain. */
export const plug: Action = (d) => {
  const tub = socket(d);
  if (!tub) return;
  const { back, r, age, alpha } = d;
  d.lights.paint(d, 'foam', tub.x - 0.73 * r, tub.y, r);
  for (let i = 0; i < 11; i++) {
    const u = (i * 0.21 + age * 2.71) % 1;
    const x = tub.x - (0.28 + 1.07 * u) * r;
    const y =
      tub.y +
      r * (0.09 + 0.24 * u * u + (noise(d.cue.seed, i) - 0.5) * 0.52 * u);
    back.print(
      i % 5 ? 'droplet' : 'quack',
      x,
      y,
      r * (0.09 + 0.18 * u),
      4 * u,
      alpha * (1 - u * 0.77),
      -1,
      1.03,
      i % 5 ? 0x86edff : 0xffffff,
    );
  }
};

/** A never-ending yellow ticket unrolls from the stamp. */
export const ticket: Action = (d) => {
  const stamp = socket(d);
  if (!stamp) return;
  const { r, t, age, x, y, back, alpha } = d;
  for (let i = 0; i < 11; i++) {
    const u = i / 11;
    const h = 0.2 * r * Math.sin(age * 14 - u * 11) * Math.sin(Math.PI * u);
    const px = x + u * (stamp.x - x),
      py = y + u * (stamp.y - y) + h;
    back.strip(
      px,
      py,
      r * 0.21,
      r * 0.11,
      0.6 * Math.cos(age * 14 - u * 11),
      0xffed8b,
      alpha,
    );
    back.strip(px, py, r * 0.078, r * 0.023, t * 1.1, 0xff5015, alpha);
  }
};

/** Six pink legs make a run for it under the picnic. */
export const march: Action = (d) => {
  const b = socket(d);
  if (!b) return;
  for (let i = 0; i < 6; i++) {
    const a = d.age * 27 + i * 3.3;
    const dx = (i - 2.5) * d.r * 0.13;
    d.back.print(
      'bentLeg',
      b.x + dx,
      b.y + d.r * (0.5 + Math.cos(a) * 0.093),
      d.r * 0.57,
      Math.sin(a) * 0.59,
      d.alpha,
      -1,
    );
  }
};

/** A foreshortened lariat spins around the shrimp's hat. */
export const lasso: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, t, alpha, front } = d;
  const y = p.y - r * 0.7,
    h = 0.18 * Math.sin(13 * t);
  link(
    front,
    p.x + r * 0.28,
    p.y,
    r * 0.33,
    -0.63 * r,
    r * 0.036,
    0xfce07a,
    alpha,
  );
  for (let i = 0; i < 13; i++) {
    const a = ((i + t) * Math.PI * 2) / 13,
      b = a + (Math.PI * 2) / 13;
    const x0 = p.x + r * 0.68 * Math.cos(a),
      y0 = y + r * h * Math.sin(a);
    const dx = p.x + r * 0.68 * Math.cos(b) - x0,
      dy = y + r * h * Math.sin(b) - y0;
    link(front, x0, y0, dx, dy, r * 0.037, 0x6b2a1d, alpha);
    link(front, x0, y0, dx, dy, r * 0.021, 0xffd25b, alpha);
  }
};
