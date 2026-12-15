import { type Action, type Scene, link } from '../scene';
import { smoothStep } from '../../../weather/clock';

function badger(age: number) {
  if (age < 0.61) return 'tailor';
  return age < 1.02 ? 'proud' : 'alarmed';
}

function tailor(d: Scene, enter: number, haul: number) {
  const { x, y, r, age, front, alpha } = d;
  const effort = age < 0.61 ? Math.sin(age * 31) * 0.85 : 0;
  const gulp = smoothStep(1.17, 1.225, age);
  const lift = Math.sin(haul * Math.PI);
  const bx = x + r * (-0.741 - enter * 0.64 - 0.161 * gulp + haul * 1.62);
  const by = y - r * (0.52 + 0.033 * effort + lift * 0.42);
  const wind = Math.min(1, age / 0.62);
  const wheel = x - r * (0.106 + enter * 0.54 - haul * 0.65);
  const crank = y - r * 0.31;
  const root = { x: bx + 0.08 * r, y: by + 0.148 * r };
  const drum = { x: x + r * 0.717, y: y - 0.51 * r };
  const mid = { x: wheel, y: crank };
  const slack = 1 - 0.94 * gulp;
  const width = r * (0.052 + 0.021 * slack);
  if (!d.lights.strand(d, root, mid, width, slack))
    link(
      front,
      root.x,
      root.y,
      wheel - root.x,
      crank - root.y,
      width * 1.8,
      0xe12e53,
      alpha,
    );
  if (!d.lights.strand(d, mid, drum, width, -slack))
    link(
      front,
      wheel,
      crank,
      drum.x - wheel,
      drum.y - crank,
      width * 1.7,
      0xec4276,
      alpha,
    );
  const pop = Math.min(1, Math.max(0, (age - 0.6) * 10));
  const gone = 1 - smoothStep(1.39, 1.51, age);
  front.print(
    badger(age),
    bx,
    by,
    r * (1 - haul * 0.66),
    0.076 * effort - 0.108 * gulp + haul * 8.61,
    alpha * gone,
    1,
    0.99 - 0.07 * effort + 0.12 * lift,
  );
  front.print(
    'gutSpool',
    wheel,
    crank,
    r * (0.49 + wind * 0.14),
    effort * 0.087 + haul * 11,
    alpha * gone,
  );
  if (age <= 0.645) {
    const turn = age * 22;
    const cx = wheel - r * 0.153,
      cy = crank - r * 0.022;
    const dx = Math.sin(turn) * r * 0.098,
      dy = -Math.cos(turn) * r * 0.11;
    link(front, cx, cy, dx, dy, 0.052 * r, 0x561630, alpha);
    link(front, cx, cy, dx, dy, 0.031 * r, 0xffc830, alpha);
    front.print('bone', cx + dx, cy + dy, r * 0.18, turn, alpha);
  }
  front.print(
    'ribbon',
    wheel,
    crank - r * 0.217,
    pop * r * 0.41,
    effort * 0.21,
    alpha * gone,
  );
}

/** One end winds up, the other starts to turn, the customer is at the
 * wrong end of the washing instruction. */
export const tailoring: Action = (d) => {
  const { x, y, r, age, front, alpha } = d;
  d.lights.paint(d, 'marquee', x, y - r * 0.52, r * 1.64, 1);
  const enter = 1 - smoothStep(0, 0.179, age);
  const haul = smoothStep(1.241, 1.49, age);
  const on = smoothStep(0.973, 1.23, age);
  const shake = Math.sin(age * 76) * on;
  const mx = x + r * (0.71 + 0.82 * enter + 0.028 * shake),
    my = y - 0.486 * r;
  const flange = alpha * (1 - smoothStep(1.459, 1.512, age));
  front.print('washer', mx, my, r * 0.969, shake * 0.068, flange);
  const size = r * 0.426 * on;
  front.print('vinyl', mx - 0.11 * r, my + 0.061 * r, size, age * 23, flange);
  front.print(
    'intestines',
    mx - 0.11 * r,
    my + 0.061 * r,
    size * 0.81,
    -age * 27,
    flange,
  );
  tailor(d, enter, haul);
  if (age > 1) {
    for (let i = 0; i < 3; i++) {
      const angle = -1.42 + i * 0.68;
      const xp = x - r * 0.86 + Math.sin(angle) * r * 0.46,
        yp = y - r * (0.96 + 0.32 * Math.cos(angle));
      front.strip(xp, yp, r * 0.061, r * 0.21, angle, 0x4c1028, flange);
      front.strip(xp, yp, r * 0.042, r * 0.18, angle, 0xffdb32, flange);
    }
  }
};

/** Six small stars press a freshly laundered skeleton. */
export const finery: Action = (d) => {
  const match = d.bodies.find((b) => b.id === d.cue.sockets[0]);
  if (!match) return;
  const { r, age, alpha, front } = d;
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.047 + age * 2.5;
    const x = match.x + Math.cos(angle) * r * 0.59;
    const y = match.y + Math.sin(angle) * r * 0.55;
    const s = (0.15 + 0.12 * Math.sin(i * 3.9 + age * 16)) * r;
    for (const a of [0, Math.PI * 0.5]) {
      front.strip(x, y, s, r * 0.035, angle + a, 0xffc128, alpha);
      front.strip(x, y, s * 0.68, r * 0.021, angle + a, 0xffffed, alpha);
    }
  }
};

function wink(d: Scene, offset: number) {
  const { x, y, r, alpha, age, front } = d;
  const pucker = smoothStep(0.466, 0.607, age);
  const blow = smoothStep(1.12, 1.274, age);
  const left = pucker - blow;
  const actress = age < 0.552 ? 'flirt' : age < 1.215 ? 'pucker' : 'smooch';
  const sway = Math.sin(age * 5.2);
  const bx =
    x + r * (0.318 - left * 0.048 + blow * 0.097 + offset + 0.019 * sway);
  const by = y - r * (0.495 + left * 0.013 + 0.011 * Math.sin(5 * age));
  front.print(actress, bx, by, r, -0.034 * sway + 0.018 * blow, alpha);
  const send = smoothStep(1.183, 1.478, age);
  if (send <= 0 || age >= 1.607) return;
  const px = x + (0.009 - 0.441 * send) * r;
  const py = y - r * (0.737 + 0.261 * send + 0.067 * Math.sin(Math.PI * send));
  front.print('carnivore', px, py, r * (0.129 + send * 0.153), -0.35, alpha);
}

/** A warm pool of light. Then an infatuated bulb pops clean out of
 * its socket, leaving a smoking post and a broken heart. */
export const lamplight: Action = (d) => {
  const { x, y, r, age, alpha, front } = d;
  d.lights.paint(d, 'marquee', x, y - r * 0.52, r * 1.373);
  const fade = 1 - smoothStep(0, 0.194, age);
  const blush = smoothStep(1.134, 1.43, age);
  const swoon = smoothStep(1.723, 1.941, age);
  const lx = x - r * (0.43 + fade * 0.5);
  const ly = y - r * 1.024;
  if (swoon < 1)
    d.lights.paint(
      d,
      'filament',
      lx,
      ly,
      r * (1.272 + 0.056 * Math.sin(age * 7)),
      blush,
    );
  front.print(
    'gasLamp',
    lx - r * swoon * 0.31,
    y - r * 0.61 * (1 - swoon),
    r * 1.242,
    -swoon * 1.46,
    alpha * (1 - swoon),
  );
  if (blush > 0 && age < 1.769) {
    const lift = blush * r * 0.33;
    front.print(
      'smitten',
      lx,
      ly,
      lift * 1.68,
      0.146 * Math.sin(age * 38),
      alpha * blush,
    );
  }
  wink(d, fade * 0.53);
};

/** A popped filament becomes a little shower of glowing glass. */
export const sparks: Action = (d) => {
  const { x, y, r, age, t, alpha, front } = d;
  d.lights.paint(d, 'filament', x, y, r * (1.34 - t), 1);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.399;
    const s = r * (0.14 + t * (1 + (i % 3) * 0.24));
    const dx = Math.cos(a) * s,
      dy = Math.sin(a) * s + r * (2.1 * t * t - t);
    front.strip(
      x + dx,
      y + dy,
      0.03 * r,
      0.16 * r,
      age * 19 + a,
      i % 2 ? 0xffef95 : 0x83f6cf,
      alpha,
    );
  }
};
