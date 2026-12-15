import { type Action, type Scene, link, socket } from '../scene';

/** The flat line is the patient's cue to leave through the ceiling. */
export const cardiogram: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, t, age, back, alpha } = d;
  const thump = Math.max(0, Math.sin((age - 0.05) * 34)) * (1 - t);
  d.lights.paint(d, 'vitals', p.x, p.y - r * 0.38, r * 1.23);
  for (const side of [-1, 1]) {
    back.print(
      'heart',
      p.x + side * r * (0.46 + thump * 0.13),
      p.y - r * (0.24 + thump * 0.28),
      r * (0.23 + thump * 0.17),
      0.38 * side,
      alpha,
    );
  }
};

interface Pin {
  x: number;
  y: number;
}
function cord(d: Scene, a: Pin, b: Pin, sag: number) {
  const { alpha, r, age, back } = d;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist > r * 4.1 || dist < 4) return;
  if (d.lights.strand(d, a, b, r * 0.062, sag * 1.85)) return;
  let x = a.x,
    y = a.y;
  const count = d.front.density < 0.6 ? 5 : 8;
  const width = r * 0.075 * Math.min(1, (2 * r) / dist);
  for (let i = 1; i <= count; i++) {
    const u = i / count;
    const arch = Math.sin(Math.PI * u);
    const xx = a.x + u * dx;
    const yy =
      a.y + u * dy + r * arch * (sag + 0.077 * Math.cos(u * 9 + age * 21));
    link(back, x, y, xx - x, yy - y, width * 1.34, 0x4b0e28, alpha);
    link(
      back,
      x,
      y,
      xx - x,
      yy - y,
      width,
      back.gentle ? 0xffb341 : 0xd31951,
      alpha,
    );
    link(
      back,
      x,
      y - width * 0.24,
      xx - x,
      yy - y,
      width * 0.18,
      0xffbc88,
      alpha,
    );
    x = xx;
    y = yy;
  }
}

/** A juicy elastic cable actually spans the flying actors. */
export const nerve: Action = (d) => {
  const a = socket(d),
    b = socket(d, 1);
  if (a && b) cord(d, a, b, 0.31);
};

/** The rope shortens and finally pulls the runners together. */
export const bowels: Action = (d) => {
  const a = socket(d),
    b = socket(d, 1),
    c = socket(d, 2);
  const swing = Math.sin(6 * d.t) * 0.39;
  if (a && b) cord(d, a, b, swing);
  if (b && c) cord(d, b, c, swing);
};

/** The pupil blinks once and trails the contents of its tear duct. */
export const tearduct: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, t, back, alpha } = d;
  for (let i = 0; i < 9; i++) {
    const u = i / 9;
    back.print(
      i % 4 ? 'droplet' : 'eye',
      d.x + u * (p.x - d.x),
      d.y + u * (p.y - d.y) + r * Math.sin(u * 3.14) * t * 1.1,
      r * (0.13 + 0.05 * i) * (1 - t * 0.47),
      -u + d.t * 11,
      alpha,
      1,
      1,
      0x97ffff,
    );
  }
};

/** A rattling set of ivories in the air above the pianist. */
export const ivories: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, age, alpha, back } = d;
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.219;
    const amp = Math.max(0, Math.cos(age * 24 - i * 1.7));
    const size = r * (0.78 + amp * 0.24);
    const x = p.x + Math.sin(a) * size,
      y = p.y - Math.cos(a) * size;
    back.strip(x, y, r * 0.17, r * 0.33, a, 0x270d36, alpha);
    back.strip(
      x,
      y,
      r * 0.14,
      r * 0.301,
      a,
      amp > 0.56 ? 0xffda46 : 0xffecd9,
      alpha,
    );
    if (i % 4 !== 2)
      back.strip(
        x + r * Math.sin(a) * 0.049,
        y - r * Math.cos(a) * 0.049,
        r * 0.081,
        r * 0.186,
        a,
        0x2f1248,
        alpha,
      );
  }
};

/** Lip prints transfer onto the kissed cheek and ricochet in hearts. */
export const lipstick: Action = (d) => {
  const p = socket(d) ?? d;
  const { r, t, alpha, front, back } = d;
  const stamp = Math.max(0, 1 - t * 3);
  front.print(
    'carnivore',
    p.x,
    p.y,
    r * (0.47 + stamp * 0.62),
    -0.4,
    alpha,
    1,
    0.72,
  );
  for (let i = 0; i < 8; i++) {
    const a = i * 2.399 + 0.3;
    const rad = r * (0.22 + 1.23 * t);
    back.print(
      'heart',
      d.x + Math.cos(a) * rad,
      d.y + Math.sin(a) * rad - r * t * 0.91,
      r * (0.29 + 0.09 * Math.sin(i)),
      a * 0.39,
      alpha,
    );
  }
};

/** A luminous X-ray on the doctor reveals his escaping skeleton. */
export const procedure: Action = (d) => {
  const doc = socket(d),
    patient = socket(d, 1);
  if (!doc) return;
  const { r, alpha, front, t } = d;
  if (patient) cord(d, doc, patient, 0.13);
  const x = doc.x - r * 0.21,
    y = doc.y - r * 0.38;
  d.lights.paint(d, 'vitals', x, y, r, 1);
  const reveal = alpha * Math.sin(Math.PI * t);
  front.print(
    'skeleton',
    doc.x,
    doc.y,
    r * 0.87,
    -0.26 + t * 0.54,
    reveal,
    1,
    1,
    0x52ffe9,
  );
  front.print(
    'eye',
    doc.x + r * 0.061,
    doc.y - r * 0.236,
    r * 0.31,
    4 * t,
    reveal,
  );
};

/** The coin return punches the donor out one drawer at a time. */
export const drawer: Action = (d) => {
  const box = socket(d);
  if (!box) return;
  const { t, r, alpha, front } = d;
  const x = box.x - Math.sin(Math.PI * t) * r * 0.44;
  const y = box.y - 53 + d.cue.facing * 32;
  front.strip(x, y, r * 0.85, r * 0.21, 0, 0x391333, alpha);
  front.strip(x, y, r * 0.77, r * 0.16, 0, 0xc78248, alpha);
  front.strip(x, y, r * 0.27, r * 0.06, 0, 0xffed40, alpha);
  front.print(
    'droplet',
    x - r * 0.38,
    y + r * 0.31 * t,
    r * 0.16,
    t * 0.4,
    alpha,
  );
};

/** Molars and tiny feathers spiral up the singer's nose. */
export const inhale: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { front, r, alpha, t } = d;
  for (let i = 0; i < 13; i++) {
    const u = 1 - ((t + i * 0.23) % 1);
    const angle = i * 2.39 + t * 5.7;
    const rad = r * (0.29 + u * 1.39);
    front.print(
      i % 3 ? 'tooth' : 'wing-left',
      p.x + Math.cos(angle) * rad,
      p.y + Math.sin(angle) * rad * 0.76,
      r * (0.091 + u * 0.21),
      angle,
      alpha,
    );
  }
};
