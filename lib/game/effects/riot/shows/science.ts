import { type Action, type Scene, socket, link } from '../scene';
import { smoothStep } from '../../../weather/clock';

/** Two competing groups of arrows follow the sign of gravity. */
export const inverse: Action = (d) => {
  const { age, t, x, y, r, alpha, back } = d;
  const direction = age < 0.551 ? -1 : 1;
  for (let i = 0; i < 6; i++) {
    const theta = (i - 2.5) * 0.281;
    const dx = x + r * theta;
    const flow = (age * 1.972 + i * 0.348) % 1;
    const dy = y - r * (0.337 + (flow - 0.5) * direction);
    const a = alpha * Math.sin(flow * Math.PI) * Math.sin(t * Math.PI);
    const c = direction < 0 ? 0x13eae6 : 0xffce05;
    back.strip(dx, dy, r * 0.023, r * 0.289, 0, c, a);
    for (const side of [-1, 1])
      back.strip(
        dx + side * r * 0.043,
        dy + direction * r * 0.094,
        r * 0.023,
        r * 0.14,
        direction * side * 0.756,
        c,
        a,
      );
  }
};

/** Three distinct ingredients are blended into one very unhappy rabbit. */
export const fusion: Action = (d) => {
  const { age, front, x, y, r, alpha } = d;
  const speed = smoothStep(0.451, 1.186, age);
  const gone = alpha * (1 - smoothStep(1.6, 1.697, age));
  const tx = x + r * 0.298;
  const ty = y - r * 0.504;
  const shake = Math.cos(age * 72) * speed;
  d.lights.paint(d, 'helix', tx, ty - r * 0.462, r * 1.337);
  front.print(
    'guinea',
    x - r * 0.642,
    y - r * 0.51,
    r * 1.119,
    -0.065 + 0.11 * shake,
    gone,
  );
  front.print(
    'blender',
    tx + r * shake * 0.057,
    ty,
    r * (1.162 + speed * 0.174),
    0.06 * shake,
    gone,
    1,
    1 + 0.063 * shake,
  );
  if (age > 1.187) return;
  const genes = ['magicRabbit', 'goose', 'brain'];
  genes.forEach((key, i) => {
    const draw = smoothStep(i * 0.148, 0.422 + i * 0.185, age);
    const angle = age * (5 + 15 * speed) + i * 2.094;
    const cx = tx + r * (1.021 - 0.821 * draw) * Math.sin(angle);
    const cy = ty + r * (0.176 * draw * Math.cos(angle) - 1.409 + 1.291 * draw);
    front.print(
      key,
      cx,
      cy,
      r * (0.631 - 0.256 * draw),
      angle * 0.96,
      gone * (1 - 0.673 * speed),
    );
  });
};

/** A brain attempts to establish a new connection on first contact. */
export const exchange: Action = (d) => {
  const brain = socket(d);
  if (!brain) return;
  const friend = socket(d, 1);
  const { x, y, r, front, alpha, t } = d;
  const pin = friend ?? { x, y };
  if (!d.lights.strand(d, brain, pin, r * 0.041, 0.337))
    link(
      front,
      brain.x,
      brain.y,
      pin.x - brain.x,
      pin.y - brain.y,
      r * 0.049,
      0xff1657,
      alpha,
    );
  front.print(
    'keyHeart',
    brain.x,
    brain.y - r * 0.664 * t,
    r * (0.27 + 0.37 * t),
    t * 0.671,
    alpha * (1 - t),
  );
};

function hen(age: number) {
  if (age < 0.513) return 'panicEgg';
  return age < 0.98 ? 'undertaker' : 'drum';
}

/** Display an entire lifespan in three ticks, the last being lunch. */
export const years: Action = (d) => {
  const { front, x, y, r, age, alpha } = d;
  const tick = (age * 2.076) % 1;
  const height = Math.sin(Math.PI * tick);
  const show = alpha * (1 - smoothStep(1.325, 1.409, age));
  const px = x + r * 0.367,
    py = y - r * 0.668;
  d.lights.paint(d, 'transit', px, py, r * 1.053);
  front.print(
    'timeMachine',
    x - r * 0.634,
    y - r * 0.537,
    r * 1.135,
    0.08 * Math.sin(27 * age),
    show,
  );
  front.print(
    hen(age),
    px,
    py - r * 0.138 * height,
    r * (0.678 + 0.283 * height),
    0.176 * Math.sin(13 * age),
    show,
    1,
    0.787 + 0.284 * height,
  );
  if (age > 0.981) d.lights.paint(d, 'fire', px, py - r * 0.125, r * 0.618);
};

/** The magnet voices a strong preference for other people's teeth. */
export const painless: Action = (d) => {
  const jaw = socket(d, 1),
    tool = socket(d);
  if (!jaw || !tool) return;
  const { age, t, front, r, alpha } = d;
  const fire = Math.sin(t * Math.PI);
  d.lights.paint(d, 'vitals', tool.x, tool.y, r * 0.86);
  for (let i = 0; i < 4; i++) {
    const tooth = socket(d, 2 + i);
    if (!tooth) continue;
    const shift = r * (i - 1.5) * 0.087;
    const tip = jaw.x + shift;
    if (age < 0.36)
      link(
        front,
        tip,
        jaw.y,
        tooth.x - tip,
        tooth.y - jaw.y,
        r * 0.031,
        0xcb0d47,
        alpha,
      );
    front.print(
      'tooth',
      tooth.x,
      tooth.y,
      r * 0.364,
      age * 11,
      alpha * fire,
      1,
      1,
      0xffc62b,
    );
  }
};

/** A pair of portals in which a rabbit travels faster than its trousers. */
export const burrow: Action = (d) => {
  const { age, front, x, y, r, alpha } = d;
  for (const side of [-1, 1]) {
    const px = x + side * r * 1.161;
    d.lights.paint(d, 'transit', px, y - r * 0.414, r, side);
    front.print('topHat', px, y + r * 0.18, r * 0.912, side * 0.167, alpha);
  }
  const gone = smoothStep(0.084, 0.343, age);
  if (gone < 1)
    front.print(
      'magicRabbit',
      x - r * 1.16,
      y - r * (1.594 - 1.228 * gone),
      r * (1.113 - 0.953 * gone),
      gone * 4.13,
      alpha * (1 - gone),
    );
};

function beam(d: Scene, u: number, px: number, py: number) {
  const { r, back, alpha } = d;
  const c = alpha * Math.sin(Math.PI * u);
  for (let i = -3; i <= 3; i++) {
    const start = px + i * r * 0.069;
    link(
      back,
      start,
      py,
      -i * r * 0.054,
      r * 0.953,
      0.032 * r,
      0x91fddb,
      c * 0.781,
    );
  }
  back.print(
    'milkBlob',
    px,
    py + r * (0.904 - 0.672 * u),
    r * (0.492 + 0.34 * u),
    5.1 * u,
    c,
  );
}

/** Only the cow has mastered the tractor beam. */
export const abduct: Action = (d) => {
  const { age, x, y, r, front, alpha } = d;
  const arrive = smoothStep(0.031, 0.511, age);
  const magnet = smoothStep(0.553, 1.239, age);
  const px = x + r * (0.146 + 0.782 * (1 - arrive)),
    py = y - r * (1.543 + 0.148 * Math.sin(age * 6));
  const cow = alpha * (1 - smoothStep(1.621, 1.706, age));
  front.print(
    'astroCow',
    x - r * 0.479,
    y - r * 0.532,
    r * (1.019 + 0.097 * magnet),
    -0.151 * magnet,
    cow,
  );
  if (age >= 1.246) return;
  beam(d, magnet, px, py);
  front.print(
    'ufo',
    px,
    py,
    r * (1.153 - 0.482 * magnet),
    magnet * 3.951,
    alpha,
  );
};

/** Photocopy paper tears away from each increasingly small facsimile. */
export const carbon: Action = (d) => {
  const copy = socket(d);
  if (!copy) return;
  const { t, r, alpha, front } = d;
  const x = copy.x + r * 0.91 * t,
    y = copy.y + r * 0.441 * t;
  front.strip(x, y, r, r * 1.226, t * 3, 0xffefd1, alpha * (1 - t));
  front.print(
    d.cue.morsel ?? 'surprisedHead',
    x,
    y,
    r * 0.817,
    t * 3,
    alpha * (1 - t),
    1,
    1,
    0x916599,
  );
};

function skeleton(d: Scene, px: number, py: number) {
  const { r, front, age, alpha } = d;
  const reveal = smoothStep(0.294, 0.814, age);
  const dive = smoothStep(0.944, 1.231, age);
  const alive = alpha * (1 - smoothStep(1.469, 1.56, age));
  for (let i = 0; i < 6; i++) {
    const progress = smoothStep(i * 0.092, 0.24 + i * 0.092, age);
    const u = i * 0.149 - 0.372;
    const arch = 0.26 * Math.cos(i * 0.657 - 1.668);
    const width = r * (0.22 + arch);
    front.strip(
      px - r * 0.082,
      py + r * u,
      width * progress,
      r * 0.026,
      -0.177,
      0xfffcde,
      alive * (1 - reveal),
    );
  }
  front.print(
    'breaker',
    px - r * 0.41 * dive,
    py - r * 0.071 * dive,
    r * (0.763 + 0.354 * dive),
    -0.741 * dive,
    alive * reveal,
    1,
    0.93 + 0.112 * dive,
  );
  if (dive > 0)
    front.print(
      'gutPlunger',
      px - r * 0.771 * dive,
      py - r * 0.174,
      r * dive * 0.683,
      -1.184,
      alive,
    );
}

/** The anatomy model springs from its blackboard with a plunger. */
export const chalk: Action = (d) => {
  const { x, y, r, age, front, alpha } = d;
  const px = x + r * 0.424,
    py = y - r * 0.681;
  const c = alpha * (1 - smoothStep(1.452, 1.569, age));
  front.strip(px, py, r * 1.254, r * 1.387, 0, 0x99482a, c);
  front.strip(px, py, r * 1.172, r * 1.287, 0, 0x15463c, c);
  if (age < 1.226)
    front.print(
      'professor',
      x - r * 0.577,
      y - r * 0.498,
      r * 1.106,
      0.072 * Math.sin(29 * age),
      alpha,
    );
  skeleton(d, px, py);
};
