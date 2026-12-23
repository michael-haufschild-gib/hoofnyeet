import type { SplashId } from '../../acts/splashes';
import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { squirt, toss } from './jet';
import { overflow, OFF, RIM, type Impact, type Shape, type Side } from './bed';
import type { Bead } from './pour';
import { salute } from './salute';

/** The bed snaps back and throws the rest after the hooves. */
function kick({ pour, dir, seed }: Side, { t, power }: Impact) {
  squirt(
    pour,
    {
      x: dir * 46,
      y: RIM,
      vx: dir * (70 + 90 * noise(seed, 5)),
      vy: -760 * power,
      girth: 12,
      start: OFF - 0.02,
      open: 0.2,
      nodes: 4,
      seed: seed + 401,
    },
    t,
  );
}

const crown: Shape = (side, hit) => {
  const { pour, dir, seed } = side;
  overflow(side, hit.t, 30);
  for (let i = 0; i < 6; i++) {
    const n = noise(seed, 20 + i);
    const tall = i % 2 ? 0.7 : 1;
    squirt(
      pour,
      {
        x: dir * (40 + 14 * i),
        y: RIM + 1.5 * i,
        vx: dir * (20 + 82 * i + 60 * n),
        vy: -(1060 - 118 * i + 90 * n) * tall * hit.power,
        girth: 21 - 1.4 * i,
        head: 0.4 + 0.24 * n,
        start: 0.01 * i,
        open: 0.2,
        nodes: i % 2 ? 4 : 5,
        seed: seed + i * 31,
      },
      hit.t,
    );
  }
  kick(side, hit);
};

/** One breaker rolls away from each side of the bed. */
const surf: Shape = ({ pour, dir, seed }, { t, power }) => {
  const swell = smoothStep(0, 0.22, t) * (1 - smoothStep(0.48, 1.1, t));
  const high = 172 * power * swell * (dir < 0 ? 0.84 : 1);
  const x = dir * (54 + 230 * (1 - Math.exp(-2.1 * t)));
  const curl = smoothStep(0.1, 0.62, t);
  const foam = -t * 330;
  const at = (u: number, v: number, r: number, i: number) => ({
    x: x + dir * u * high,
    y: Math.min(-3, -v * high),
    r: r * high,
    flow: foam + i * 34,
  });
  const ridge = [
    at(-0.86, 0, 0.03, 0),
    at(-0.5, 0.17, 0.12, 1),
    at(-0.22, 0.46, 0.17, 2),
    at(-0.03, 0.76, 0.14, 3),
    at(0.19, 0.93, 0.1, 4),
    at(0.41, 0.94 - 0.12 * curl, 0.07, 5),
    at(0.58, 0.8 - 0.22 * curl, 0.045, 6),
    at(0.63 - 0.07 * curl, 0.6 - 0.26 * curl, 0.022, 7),
  ];
  for (let i = 1; i < ridge.length; i++) {
    const [a, b] = [ridge[i - 1], ridge[i]];
    if (a && b) pour.link(a, b);
  }
  pour.link(at(-0.52, 0.05, 0.1, 0), at(0.02, 0.05, 0.11, 2));
  pour.link(at(-0.24, 0.24, 0.17, 1), at(0.02, 0.05, 0.1, 2));
  // Little claws along the crest. Each of them lets go of a drop.
  for (let i = 0; i < 4; i++) {
    const n = noise(seed, 60 + i);
    const u = 0.27 + 0.11 * i;
    const v = 0.95 - 0.1 * i * curl;
    const claw = 0.09 + 0.11 * n + 0.06 * curl;
    pour.link(at(u, v, 0.034, i), at(u + claw, v + 0.05 - claw, 0.012, i));
    const born = 0.16 + 0.09 * i;
    const from = {
      x: dir * (110 + 210 * born + 20 * i),
      y: -(128 + 14 * n) * power,
      r: 4 + 5 * n,
    };
    toss(pour, from, dir * (170 + 260 * n), -240 - 240 * n, t - born);
  }
};

/** An artery nobody is holding. */
const hose: Shape = (side, hit) => {
  const { pour, dir, seed } = side;
  const back = dir < 0;
  squirt(
    pour,
    {
      x: dir * 82,
      y: RIM - 6,
      vx: dir * (back ? 300 : 250),
      vy: -(back ? 760 : 930) * hit.power,
      girth: 13,
      start: back ? 0.06 : 0,
      open: 1.35,
      nodes: 38,
      seed,
      whip: 0.44,
    },
    hit.t,
    0.76,
  );
  overflow(side, hit.t, 14);
};

/** Swells up like chewing gum. One of them outlives the take-off. */
const balloon: Shape = ({ pour, dir, seed }, { t, power }) => {
  const pop = dir < 0 ? 0.42 : 0.66;
  const x = dir * 128;
  const size = 58 * power * (1 - Math.exp(-6.5 * t));
  if (t < pop) {
    const wave = Math.sin(t * 34) * Math.exp(-3 * t) * 0.3;
    const y = RIM - size * 0.92;
    const long = size * (0.2 + wave);
    const r = size * (0.86 - wave * 0.4);
    pour.link({ x: x - long, y, r }, { x: x + long, y: y - 3, r, flow: 30 });
    pour.link(
      { x: dir * 58, y: RIM + 5, r: 15 },
      { x: x - dir * size * 0.5, y: y + size * 0.42, r: size * 0.3 },
    );
    return;
  }
  const age = t - pop;
  for (let i = 0; i < 12; i++) {
    const n = noise(seed, 80 + i);
    const a = i * 0.524 + n * 0.3;
    const from = {
      x: x + Math.cos(a) * 45,
      y: RIM - 55 + Math.sin(a) * 45,
      r: 5 + 9 * n,
      flow: i * 23,
    };
    const v = 330 + 330 * n;
    toss(pour, from, Math.cos(a) * v, Math.sin(a) * v - 260, age);
  }
  const rag = 1 - smoothStep(0, 0.34, age);
  pour.link(
    { x: dir * 62, y: RIM + 3, r: 13 * rag },
    { x: x - dir * 24, y: RIM - 34 * rag + 20, r: 6 * rag },
  );
};

/** Somebody has drilled into the bed. She leaves on top of it. */
const geyser: Shape = (side, hit) => {
  const { pour, dir, seed } = side;
  const { t, power } = hit;
  if (dir > 0) {
    for (const d of [-1, 1] as const) {
      overflow({ ...side, dir: d }, t, 12);
      squirt(
        pour,
        {
          x: d * 84,
          y: RIM,
          vx: d * (240 + 80 * noise(seed, d + 7)),
          vy: -430 * power,
          girth: 12,
          start: 0.02,
          open: 0.2,
          nodes: 5,
          seed: seed + d,
        },
        t,
      );
    }
    return;
  }
  const start = 0.09;
  const base = { y: RIM + 2, start, seed };
  const vy = -1290 * power;
  squirt(
    pour,
    {
      ...base,
      x: 8,
      vx: 34,
      vy,
      girth: 36,
      open: 0.62,
      nodes: 8,
      head: 1.05,
    },
    t,
  );
  // The top opens like an umbrella.
  for (let i = 0; i < 4; i++) {
    const d = i % 2 ? 1 : -1;
    const wide = i < 2 ? 1 : 0.5;
    squirt(
      pour,
      {
        ...base,
        x: 8 + d * 12,
        vx: 34 + d * 420 * wide,
        vy: vy * (0.97 - 0.24 * wide),
        girth: 23,
        head: 0.7,
        open: 0.24,
        nodes: 5,
        seed: seed + i * 9,
      },
      t,
    );
  }
};

/** The glue holds on to every hoof until it no longer can. */
const taffy: Shape = (side, hit) => {
  const { pour, dir, seed } = side;
  const { t, power } = hit;
  const foot = hit.feet[dir < 0 ? 0 : 1];
  const root = { x: dir * 44, y: RIM + 2 };
  const long = Math.hypot(foot.x - root.x, foot.y - root.y);
  const snap = t < OFF ? 0 : smoothStep(235, 330, long);
  const rise = smoothStep(0, 0.12, t);
  const calm = 1 - smoothStep(0.85, 1.3, t);
  const thin = 1 / Math.sqrt(1 + long / 75);
  const wag = Math.sin(t * 31 + dir) * 9 * snap;
  let last: Bead = { ...root, r: 25 * rise * calm };
  for (let i = 1; i < 5; i++) {
    const u = i / 5;
    const v = u * (1 - 0.72 * snap);
    const waist = 0.36 + 0.64 * Math.pow(Math.abs(2 * u - 1), 1.4);
    const next = {
      x: root.x + (foot.x - root.x) * v + wag * u,
      y: root.y + (foot.y - root.y) * v + 22 * Math.sin(v * 3.14) * (1 - snap),
      r: 25 * rise * thin * (waist + snap * 0.4) * calm,
      flow: u * long,
    };
    pour.link(last, next);
    last = next;
  }
  const grip = { ...foot, r: 13 * rise * (1 - smoothStep(0.8, 1.2, t)) };
  if (snap < 1) pour.link(last, { ...grip, flow: long });
  else pour.drop(grip, 0, -300);
  for (let i = 0; i < 2; i++) {
    const n = noise(seed, 40 + i);
    squirt(
      pour,
      {
        x: dir * (76 + 16 * i),
        y: RIM + 2,
        vx: dir * (70 + 130 * i + 50 * n),
        vy: -(640 - 170 * i) * power,
        girth: 25 - 5 * i,
        start: 0.03 * i,
        open: 0.26,
        nodes: 6,
        seed: seed + i * 17,
      },
      t,
    );
  }
};

/** Dancing waters, one after the other. */
const fountain: Shape = (side, hit) => {
  const { pour, dir, seed } = side;
  for (let i = 0; i < 5; i++) {
    const a = 1.45 - i * 0.235;
    const v = (1020 - 40 * i + 70 * noise(seed, i)) * hit.power;
    squirt(
      pour,
      {
        x: dir * (54 + 10 * i),
        y: RIM,
        vx: dir * v * Math.cos(a),
        vy: -v * Math.sin(a),
        girth: 14,
        head: 0.72,
        start: 0.055 * (dir < 0 ? i : 4 - i),
        open: 0.17,
        nodes: 5,
        seed: seed + i * 7,
      },
      hit.t,
    );
  }
  overflow(side, hit.t, 10);
};

/** Pure pictures of a moment. Any time can be drawn without the one before. */
export const SHAPES: Record<SplashId, Shape> = {
  crown,
  surf,
  hose,
  balloon,
  geyser,
  taffy,
  fountain,
  salute,
};
