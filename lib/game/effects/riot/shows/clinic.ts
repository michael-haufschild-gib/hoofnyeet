import { smoothStep } from '../../../weather/clock';
import { type Action, type Scene, link } from '../scene';

function donor(d: Scene, drink: number, press: number) {
  const { age, front, x, y, r, alpha } = d;
  const gone = 1 - smoothStep(1.484, 1.586, age);
  const pose = age < 0.786 ? 'flexPig' : age < 1.205 ? 'palePig' : 'flatPig';
  const flatten = smoothStep(1.125, 1.271, age);
  const lean = 1 - smoothStep(0, 0.268, age);
  const w = 1.04 - 0.24 * drink + 0.033 * press;
  const dx = x - r * (0.47 + lean * 0.76);
  const dy = y - r * (0.51 - 0.13 * drink - 0.172 * flatten + 0.012 * press);
  front.print(
    pose,
    dx,
    dy,
    r * w,
    0.034 * press - 0.067 * lean,
    alpha * gone,
    1,
    1 - 0.07 * drink,
  );
  return {
    x: dx + r * w * (0.312 - 0.12 * drink),
    y: dy - r * w * (0.207 - 0.071 * drink),
  };
}

function siphon(
  d: Scene,
  arm: { x: number; y: number },
  tip: { x: number; y: number },
) {
  const { front, r, age, alpha } = d;
  if (age < 0.33 || age > 1.286) return;
  const dx = tip.x - arm.x,
    dy = tip.y - arm.y;
  const width = r * 0.047;
  if (!d.lights.strand(d, arm, tip, width, 0.24)) {
    link(front, arm.x, arm.y, dx, dy, width * 1.49, 0x40152a, alpha);
    link(front, arm.x, arm.y, dx, dy, width, 0xf41e4a, alpha);
  }
  for (let i = 0; i < 4; i++) {
    const u = (age * 3.67 + i * 0.25) % 1;
    front.print(
      'droplet',
      arm.x + u * dx,
      arm.y + u * dy,
      r * 0.152,
      -0.941,
      alpha,
      1,
      0.78,
    );
  }
}

function mosquito(d: Scene, drink: number, press: number) {
  const { age, r, x, y, front, alpha } = d;
  const rush = 1 - smoothStep(0.013, 0.36, age);
  const full = age > 0.695;
  const bulge = smoothStep(0.688, 1.237, age);
  const strain = smoothStep(1.2, 1.501, age);
  const shriek = 0.015 * Math.sin(83 * age) * strain;
  const z = r * (0.69 + 0.517 * bulge + 0.047 * press + 0.19 * strain);
  const pose = full ? 'glutton' : 'nurse';
  const dx = x + r * (0.115 + 1.29 * rush + 0.31 * drink + shriek);
  const dy =
    y -
    r * (0.969 - 0.16 * drink + 0.125 * strain + Math.cos(age * 31) * 0.023);
  const stay = alpha * (1 - smoothStep(1.493, 1.533, age));
  front.print(
    pose,
    dx,
    dy,
    z,
    0.129 * rush + 0.037 * press,
    stay,
    1,
    1 - 0.043 * press,
  );
  if (full && stay > 0.1 && age < 1.51) {
    const sac = d.lights.paint(
      d,
      'plasma',
      dx + z * 0.035,
      dy + z * 0.084,
      z * 0.276,
    );
    if (sac) sac.alpha = stay * 0.84;
  }
  return { x: dx - z * 0.425, y: dy + z * (full ? 0.237 : 0.387) };
}

/** Even the platelet has a knife and fork. Its first bite pops the nurse. */
export const donation: Action = (d) => {
  const { age, r, x, y, alpha, front } = d;
  const drink = smoothStep(0.417, 1.24, age);
  const press = age < 0.36 ? 0 : Math.sin(age * 28.8);
  const arm = donor(d, drink, press);
  const tip = mosquito(d, drink, press);
  siphon(d, arm, tip);
  const up = smoothStep(1.157, 1.46, age);
  if (up > 0 && age < 1.529)
    front.print(
      'platelet',
      x + r * (1.01 - 0.247 * up),
      y - r * (0.11 + 0.663 * up),
      r * 0.504 * up,
      -0.44 * up,
      alpha,
      -1,
    );
};

/** A wobbling surface tears into droplets while clots and teeth scatter. */
export const rupture: Action = (d) => {
  const { x, y, t, age, alpha, r, front } = d;
  const spray = d.lights.paint(d, 'plasma', x, y, r * 1.09, 1);
  if (spray) spray.alpha *= 1 - smoothStep(0.3, 0.86, t);
  const n = 7 + Math.round(front.density * 9);
  for (let i = 0; i < n; i++) {
    const turn = i * 2.399 + 0.084;
    const u = Math.min(1, t * (0.86 + 0.13 * (i % 4)));
    const dx = r * Math.cos(turn) * u * 1.23;
    const dy = r * u * (Math.sin(turn) * 1.28 + 1.51 * u - 0.63);
    const part = i % 4 === 0 ? 'platelet' : 'droplet';
    front.print(
      part,
      x + dx,
      y + dy,
      r * (0.149 + 0.147 * (i % 3)) * (1 - 0.5 * u),
      turn + age * 7,
      alpha * (1 - u * u),
    );
  }
};

function pliers(d: Scene, tug: number, bite: number) {
  const { x, y, front, r, age, alpha } = d;
  const yank = smoothStep(0.742, 1.323, age);
  const a = 0.211 * tug - 0.121 * yank;
  const dentist = age > 0.45 ? 'extract' : 'dentist';
  const dx = x + r * (0.74 - 0.415 * bite + 0.411 * yank + 0.044 * tug);
  const dy = y - r * (0.565 + 0.022 * Math.cos(age * 25) - yank * 0.047);
  const size = r * 1.19;
  front.print(
    dentist,
    dx,
    dy,
    size,
    a,
    alpha * (1 - smoothStep(1.31, 1.368, age)),
  );
  return { x: dx - size * 0.374, y: dy - size * (0.057 + 0.374 * a) };
}

/** A respectable check-up until the dentist pulls the next six feet out. */
export const dentistry: Action = (d) => {
  const { x, y, r, age, alpha, front } = d;
  const pull = smoothStep(0.431, 1.327, age);
  const bite = smoothStep(0.08, 0.47, age);
  const tug = Math.sin(age * 33) * pull;
  const px = x - r * (0.49 + 0.17 * pull + 0.024 * tug);
  const py = y - r * (0.519 + 0.036 * bite);
  const size = r * (1 + 0.11 * pull);
  const key = age < 0.464 ? 'buck' : 'twinge';
  const gone = 1 - smoothStep(1.285, 1.339, age);
  front.print(key, px, py, size, 0.021 * tug, alpha * gone, 1, 1 - 0.09 * pull);
  const tip = pliers(d, tug, bite);
  if (age < 0.454 || gone <= 0) return;
  const root = { x: px + 0.397 * size, y: py - 0.049 * size };
  d.lights.strand(d, root, tip, r * (0.046 - 0.022 * pull), 0.14);
  link(
    front,
    root.x,
    root.y,
    tip.x - root.x,
    tip.y - root.y,
    r * 0.025,
    0xff5076,
    alpha * gone,
  );
  front.print(
    'tooth',
    tip.x,
    tip.y,
    r * 0.213,
    -0.346 + 0.34 * tug,
    alpha * gone,
  );
  for (let i = 0; i < 4; i++) {
    const u = (i * 0.25 + age * 2) % 1;
    front.print(
      'droplet',
      px + r * (0.14 - u * 0.42),
      py - r * (0.36 + 0.28 * u),
      r * 0.12,
      tug - u,
      alpha * gone * (1 - u),
      1,
      1,
      0xffadb4,
    );
  }
};
