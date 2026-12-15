import type { GearCue, Oddity } from '../../equipment/cues';
import { smoothStep } from '../../weather/clock';
import type { Players } from './players';
import type { Stage } from './motion';

interface Launch {
  d: Stage;
  x: number;
  y: number;
  r: number;
  t: number;
  angle: number;
  alpha: number;
  cue: GearCue;
}
type Feature = (p: Players, f: Launch) => void;

// The organ, beater and hairpiece each leave along a different arc.
const balloon: Feature = (p, { x, y, d, r, t, alpha }) => {
  const dx = d.s.x - x,
    dy = d.s.y - y;
  p.strip(
    x + dx * 0.5,
    y + dy * 0.5,
    Math.hypot(dx, dy),
    2,
    Math.atan2(dy, dx),
    0x401633,
    alpha,
  );
  p.print('gear/balloon', x, y, r, 0.19 * Math.sin(t * 6), alpha);
};
const sneeze: Feature = (p, { x, y, t, r, alpha, cue }) => {
  const arc = Math.sin(t * Math.PI);
  const z = Math.min(cue.intensity, 3);
  for (let i = 0; i < 6; i++) {
    const h = (i % 3) * 0.35;
    const dx = (i + 1) * (0.093 + t * 0.11 * z);
    p.print(
      'soap',
      x - dx * r,
      y + r * (0.27 + arc * h - 0.4 * t * t),
      r * (0.21 + h * 0.31),
      i + 4 * t,
      alpha,
      1,
      0.7 + arc * 0.6,
      0xb8ff10,
    );
  }
  p.print(
    'gear/sneeze',
    x,
    y,
    r * (0.8 + 0.5 * arc),
    0.13 * Math.sin(t * 7),
    alpha,
    1,
    1 + 0.17 * arc,
  );
};
const pepper: Feature = (p, { x, y, t, angle, r, alpha }) => {
  for (let i = 0; i < 6; i++) {
    const u = i / 6;
    const wobble = Math.sin(u * 7 + t * 10) * 0.13;
    p.print(
      'splat',
      x - u * r * 1.47,
      y + wobble * r,
      r * (0.6 - 0.42 * u),
      wobble,
      alpha,
      1,
      0.92,
      0xff9913,
    );
    p.strip(
      x - u * r * 1.4,
      y + wobble * r,
      r * 0.42,
      r * 0.066,
      wobble,
      0xffde31,
      alpha * (1 - u),
    );
  }
  p.print('gear/pepper', x, y, r, angle, alpha, -1);
};
const dairy: Feature = (p, { x, y, r, t, alpha }) => {
  for (let i = 0; i < 3; i++) {
    const slope = (i - 1) * 0.26;
    const xx = x + slope * r * 1.24;
    p.strip(
      xx,
      y + r * 0.62,
      r * 0.084,
      r * (0.77 + t),
      -slope,
      0xfeffde,
      alpha,
    );
    p.print(
      'tooth',
      xx + r * (t + 0.22) * slope,
      y + r * (0.98 + t * 0.65),
      r * 0.16,
      i + 5 * t,
      alpha * 0.9,
    );
  }
  p.print('gear/udder', x, y, r, -0.11, alpha, 1, 1 + 0.139 * Math.cos(t * 9));
};
const scramble: Feature = (p, { x, y, r, t, alpha, angle }) => {
  const hair = angle + 2 * t;
  for (let i = 0; i < 4; i++) {
    const a = hair + i * 1.57;
    const rad = r * (0.39 + t * 0.42);
    p.print(
      i % 2 ? 'panicEgg' : 'eggatha',
      x + Math.cos(a) * rad,
      y + Math.sin(a) * rad * 0.63,
      r * 0.38,
      a,
      alpha,
    );
  }
  p.print('gear/beater', x, y, r, 0.33 * Math.sin(t * 16), alpha);
};
const letter: Feature = (p, { x, y, r, t, alpha }) => {
  for (let i = 0; i < 3; i++) {
    const u = (t + 0.25 * i) % 1;
    p.print(
      'heartPilot',
      x + Math.sin(u * 9) * r * 0.44,
      y - u * r * 1.6,
      r * 0.45,
      -0.35 + u,
      alpha * (1 - u),
    );
  }
  p.print('gear/cupid', x, y, r, 0.23 * Math.sin(t * 6.3), alpha);
};

const special: Partial<Record<Oddity, Feature>> = {
  balloon,
  sneeze,
  pepper,
  udder: dairy,
  beater: scramble,
  cupid: letter,
};

/** The extra altitude and thrust earned in flight have a physical source.
 * Never put the perk between the oncoming rider and the horse. */
export function contraption(
  p: Players,
  d: Stage,
  cue: GearCue,
  age: number,
  rank: number,
) {
  const { item } = cue;
  const t = age / 0.93;
  const wave = Math.sin(Math.PI * t);
  const r = d.size * (rank === 0 ? 0.71 : 0.49) * (0.66 + 0.42 * wave);
  const x = d.s.x - d.near - r * (0.69 + 0.26 * t + 0.38 * rank);
  const y =
    d.s.y -
    r *
      ((item === 'balloon' || item === 'wig' ? 1.45 : 0.58) * wave +
        (rank % 2 ? -0.94 : 0.05));
  const alpha = (1 - smoothStep(0.6, 1, t)) * smoothStep(0, 0.084, t);
  const angle = Math.sin(7 * t + rank) * 0.32;
  const effect = special[item];
  if (effect) effect(p, { x, y, r, t, angle, alpha, cue, d });
  else {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + 7 * t;
      p.print(
        'wing-left',
        x + r * Math.cos(a) * 0.7,
        y + r * Math.sin(a) * 0.6,
        r * 0.39,
        a,
        alpha,
      );
    }
    p.print(
      'gear/' + item,
      x,
      y,
      r,
      angle,
      alpha,
      1,
      1 + 0.08 * Math.sin(15 * t),
    );
  }
}
