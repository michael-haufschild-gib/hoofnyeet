import { type Action, type Scene, socket, link } from '../scene';
import { smoothStep } from '../../../weather/clock';

/** A rubbery lower jaw and tongue chase dinner. */
export const pursuit: Action = (d) => {
  const pup = socket(d),
    meal = socket(d, 1);
  if (!pup || !meal) return;
  const snout = { x: pup.x + pup.w * 0.36, y: pup.y - pup.h * 0.096 };
  if (Math.hypot(meal.x - snout.x, meal.y - snout.y) > d.r * 2.99) return;
  if (!d.lights.strand(d, snout, meal, 12, 0.74))
    link(
      d.front,
      snout.x,
      snout.y,
      meal.x - snout.x,
      meal.y - snout.y,
      13,
      0xe81a49,
      d.alpha,
    );
};

/** A flamingo starts its downswing before the eye gets there. */
export const croquet: Action = (d) => {
  const { x, y, r, age, front, alpha } = d;
  const swing = smoothStep(0.065, 0.24, age);
  const angle = 0.59 - 1.79 * swing;
  front.print(
    'flamingo',
    x + r * (0.68 + 0.41 * Math.sin(angle)),
    y - r * 0.648,
    r * 1.281,
    angle,
    alpha * (1 - smoothStep(0.202, 0.271, age)),
  );
};

/** Officious molars award incredibly low marks, each on a separate beat. */
export const judges: Action = (d) => {
  const { front, r, x, y, alpha, age } = d;
  if (age < 0.39) return;
  for (let i = 0; i < 3; i++) {
    const u = smoothStep(0.396 + 0.089 * i, 0.59 + 0.089 * i, age);
    const cx = x + (i - 1) * r * 0.557;
    const cy = y - r * (u * 0.864 + 0.122);
    front.print('tooth', cx, cy, r * 0.49, 0.19 * (i - 1), alpha * u);
    for (let j = 0; j < 2; j++) {
      const a = 0.81 * (j ? -1 : 1);
      front.strip(cx, cy, r * 0.068, r * 0.32, a, 0xc30632, alpha * u);
    }
  }
};

/** Inflame only the actual victim. The insect leaves with a smaller backside. */
export const welt: Action = (d) => {
  const bite = socket(d);
  if (!bite) return;
  const { r, t, alpha, front } = d;
  const swell = Math.sin(t * 3.14159);
  const x = bite.x - 0.28 * bite.w,
    y = bite.y - 0.168 * bite.h;
  const spot = d.lights.paint(d, 'plasma', x, y, r * swell * 0.684);
  if (!spot) front.print('jam', x, y, r * swell, 0, alpha);
};

/** The pouch contains the actor which disappeared from the stage. */
export const pouch: Action = (d) => {
  const beak = socket(d);
  if (!beak) return;
  const { r, age, t, alpha, front } = d;
  const pulse = Math.sin(t * Math.PI);
  const cy = beak.y + r * 0.015;
  const cx = beak.x - r * 0.19;
  front.print('splat', cx, cy, r * (0.56 + 0.47 * pulse), 0.3, alpha);
  front.print(
    d.cue.morsel ?? 'eye',
    cx,
    cy,
    r * (0.71 + 0.14 * pulse),
    age * 9,
    alpha,
    1,
    0.8 + 0.21 * pulse,
  );
};

/** Only the suit of hearts contains an actual heart. */
export const flush: Action = (d) => {
  const dealer = socket(d);
  if (!dealer) return;
  const { front, r, t, alpha } = d;
  for (let i = 0; i < 5; i++) {
    const u = Math.min(1, Math.max(0, 1.81 * t - 0.051 * i));
    const a = 0.36 * (i - 2);
    const x = dealer.x - r * (0.196 + u * 0.539) + r * Math.sin(a) * u * 1.41;
    const y = dealer.y - r * u * (1.26 * Math.cos(a) - 0.239);
    const w = r * 0.327 * u;
    front.strip(x, y, w, w * 1.316, a, 0x290b28, alpha);
    front.strip(x, y, w * 0.902, w * 1.214, a, 0xffecd2, alpha);
    front.print(
      i === 2 ? 'pulse' : 'keyHeart',
      x,
      y,
      w * (i === 2 ? 1.033 : 0.716),
      a,
      alpha,
    );
  }
};

/** The trumpeter has sneezed his own instrument into the audience. */
export const gesundheit: Action = (d) => {
  const { x, y, r, alpha, age, front } = d;
  if (age < 0.841) {
    const pre = smoothStep(0.09, 0.784, age);
    const shake = Math.cos(age * 56) * pre;
    front.print(
      'sneezer',
      x - 0.19 * r + shake * r * 0.025,
      y - r * (0.46 + pre * 0.145),
      r * (1 + pre * 0.21),
      shake * 0.061,
      alpha,
      1,
      1 - 0.097 * pre,
    );
  } else {
    const kick = smoothStep(0.841, 1.02, age);
    front.print(
      'exposed',
      x + r * (kick * 0.581 - 0.124),
      y - r * (0.37 + 0.316 * Math.sin(Math.PI * kick)),
      r * 0.811,
      kick * 0.147,
      alpha * (1 - smoothStep(1.334, 1.418, age)),
    );
  }
};

function feathers(d: Scene, pride: number) {
  const { x, y, r, age, back } = d;
  d.lights.paint(d, 'retina', x, y - 1.16 * r, 1.012 * r);
  for (let i = -5; i <= 5; i++) {
    const a = i * (0.051 + pride * 0.234) + 0.038 * Math.sin(age * 21 + i);
    const lift = r * (0.43 + 0.32 * pride);
    const cx = x + Math.sin(a) * lift;
    const cy = y - r * 0.367 - Math.cos(a) * lift;
    back.print(
      'quill',
      cx,
      cy,
      r * (1.089 + 0.266 * pride),
      a - 0.584,
      d.alpha,
    );
  }
}

/** Five pairs of eyes join the chorus. Then the real eyeballs come loose. */
export const plumage: Action = (d) => {
  const { x, y, r, age, alpha, front } = d;
  const pride = smoothStep(0.14, 0.687, age);
  if (age < 0.976) {
    feathers(d, pride);
    front.print(
      'peacock',
      x,
      y - r * 0.52,
      r * 1.211,
      0.073 * Math.sin(age * 11),
      alpha,
    );
  } else {
    const jump = smoothStep(0.979, 1.302, age);
    front.print(
      'plucked',
      x + r * 0.326 * jump,
      y - r * (0.426 + 0.227 * Math.sin(Math.PI * jump)),
      r * 0.921,
      0.141,
      alpha * (1 - smoothStep(1.47, 1.562, age)),
    );
  }
};

/** Cheap theatre seams open onto two less than happy colleagues. */
export const seam: Action = (d) => {
  const { x, y, r, front, alpha, age } = d;
  const t = Math.min(1, age / 0.59);
  if (t < 1) {
    const step = Math.abs(Math.cos(age * 20));
    const cx = x - r * 1.275 * (1 - t) * (1 - t);
    front.print(
      'costume',
      cx,
      y - r * (0.589 + 0.08 * step),
      r * 1.37,
      -0.087 + 0.12 * step,
      alpha,
      1,
      0.996 + 0.061 * step,
    );
    if (t > 0.585)
      front.print('splat', cx, y - r * 0.55, r * (t - 0.58), age * 4, alpha);
    return;
  }
  const gap = smoothStep(0.55, 0.784, age);
  const punch = smoothStep(1.162, 1.53, age);
  const dx = r * (0.17 + 0.338 * gap);
  const show = alpha * (1 - smoothStep(1.515, 1.569, age));
  const jiggle = age < 1.16 ? 0.014 * Math.sin(age * 39) : 0;
  front.print(
    'hindMan',
    x - dx + 0.255 * r * punch,
    y - r * 0.443,
    r * 1.124,
    0.12 * punch + jiggle,
    show,
  );
  front.print(
    'foreMan',
    x + dx,
    y - r * 0.56,
    r * 1.197,
    -0.16 * gap + jiggle,
    show,
  );
  if (age > 1.063)
    front.print(
      'haymaker',
      x + r * (-0.383 + 0.617 * punch),
      y - r * 0.704,
      r * (0.193 + 0.528 * punch),
      0.02,
      show,
    );
};
