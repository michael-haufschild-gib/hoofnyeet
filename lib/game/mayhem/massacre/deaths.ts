import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { coasting, falling } from '../ballistics';
import { CURB } from '../performances';
import type { Casualty } from '../toll';
import type { Slab, Victim } from './slab';

const TOSS = { gravity: 1500, floor: CURB - 34, spring: 0.34 };
const GIBS = { gravity: 1900, floor: CURB - 6, spring: 0.4 };

type Act = (stage: Slab, v: Victim) => void;

/** A drawing that has just dropped into place: too tall, too flat, right. */
function settle(t: number, by = 0.4) {
  return 1 + by * Math.exp(-t * 7) * Math.cos(t * 26);
}

/** One clean arc in one piece, face first, and a small bounce. */
function hurled(stage: Slab, v: Victim) {
  const lift = 700 + 260 * noise(v.seed, 1);
  const x = v.x + coasting(v.t, v.carry * 0.78, 0.7);
  const y = falling(v.t, CURB - 60, -lift, TOSS);
  const land = lift / 750;
  const turn = Math.min(v.t, land) * (6.6 / land);
  const flat = 0.2 * Math.exp(-Math.max(0, v.t - land) * 9);
  const squash = 1 - (v.t > land ? flat : 0);
  stage.air.print(v.part, x, y, 122, v.side * turn, 1, 1, squash);
}

/** The head leaves on its own rocket. The body has not been told yet. */
function decapitated(stage: Slab, v: Victim) {
  const [top, tail] = stage.offcuts.halves(v.part);
  const climb = 130 * v.t + 460 * v.t * v.t;
  const x = v.x + coasting(v.t, v.carry * 0.55, 0.5);
  const spin = v.side * v.t * 9;
  stage.air.print(top, x, CURB - 104 - climb, 88, spin);
  // It pats the place where the head was.
  const stagger = Math.sin(v.t * 9) * 0.13;
  stage.stand(tail, v.x + Math.sin(v.t * 4.5) * 16, 80, stagger);
  stage.spurt(v, v.x + Math.sin(v.t * 4.5) * 16, CURB - 62);
}

/** Width, share of the height and colour of what a cut lays open. */
const CUT = [
  [9, 0.84, 0x7d0c16],
  [6, 0.78, 0xd8323a],
  [2.4, 0.6, 0xf6e7c8],
] as const;

const HALVES = [
  { way: -1, name: 'left', region: [0, 0, 0.5, 1] },
  { way: 1, name: 'right', region: [0.5, 0, 0.5, 1] },
] as const;

/** One half on its hinge at the feet. `u` counts from the first gap. */
function topple(
  stage: Slab,
  v: Victim,
  { way, name, region }: (typeof HALVES)[number],
  u: number,
) {
  const key = stage.offcuts.piece(v.part, name, region);
  const half = stage.offcuts.art[key];
  if (!half) return;
  const down = u - 1 / 3;
  const bounce = Math.exp(-down * 6) * Math.abs(Math.sin(down * 14));
  const lean = way * (down < 0 ? 12.78 * u * u : 1.42 - 0.16 * bounce);
  const tall = 92;
  const wide = (tall * half.width) / half.height;
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const x = v.x + way * u * 14 + (sin * tall) / 2;
  const y = CURB + 10 - (cos * tall) / 2;
  const out = (way * wide) / 2;
  const size = Math.max(tall, wide);
  stage.ground.print(key, x + out * cos, y + out * sin, size, lean);
  // The cut itself: meat, and the bone in the middle of it.
  const open = smoothStep(0, 0.1, u);
  for (const [width, share, tint] of CUT)
    stage.ground.strip(x + way, y, width * open, tall * share, lean, tint, 1);
}

/** Sawn in two from top to bottom. Both halves need a moment to notice. */
function split(stage: Slab, v: Victim) {
  const u = Math.max(0, v.t - 0.24);
  for (const half of HALVES) topple(stage, v, half, u);
  if (u) stage.spurt({ ...v, t: u }, v.x, CURB - 52);
}

/** Lumps of the finished explosion, as shares of the drawing, and the way
 * each of them leaves. */
const LUMPS = [
  [[0.1, 0.02, 0.33, 0.28], -0.5],
  [[0.5, 0, 0.23, 0.21], 0.12],
  [[0.78, 0.07, 0.2, 0.16], 0.55],
  [[0.6, 0.21, 0.2, 0.13], 0.3],
  [[0.77, 0.28, 0.23, 0.15], 0.85],
  [[0, 0.25, 0.33, 0.17], -0.9],
  [[0.06, 0.57, 0.28, 0.22], -0.7],
  [[0.25, 0.6, 0.28, 0.32], -0.2],
  [[0.54, 0.72, 0.44, 0.28], 0.05],
] as const;
/** Seconds of getting bigger. */
const SWELL = 0.3;

/** Gets rounder and rounder until there is no more round to be had. */
function burst(stage: Slab, v: Victim) {
  if (v.t < SWELL) {
    const full = v.t / SWELL;
    const shake = Math.sin(v.t * 90) * 0.09 * full;
    stage.stand(v.part, v.x, 84 + 86 * full * full, shake, 1 - shake);
    return;
  }
  const t = v.t - SWELL;
  for (const [i, [region, way]] of LUMPS.entries()) {
    const key = stage.offcuts.piece('mayhem-burst', 'lump-' + i, region);
    const luck = noise(v.seed, 40 + i);
    const rise = -(520 + 620 * luck) * (1 - Math.abs(way) * 0.4);
    const x = v.x + coasting(t, way * 760 + v.carry * 0.35, 1.6);
    const y = falling(t, CURB - 70, rise, GIBS);
    const air = Math.min(t, 1.5) * Math.exp(-t * 0.4);
    stage.air.print(key, x, y, 34 + 150 * region[2], way * air * 11);
  }
}

/** The stake arrives with two guests already on it. */
function skewered(stage: Slab, v: Victim) {
  const fall = 0.14;
  if (v.t < fall) stage.stand(v.part, v.x, 78);
  const u = Math.max(0, v.t - fall);
  const quiver = 0.24 * Math.exp(-u * 4.5) * Math.sin(u * 44);
  stage.act('mayhem-kebab', v.x, 176, {
    t: v.t,
    lean: quiver,
    squash: u ? settle(u, -0.22) : 1.12,
    lift: 640 * (1 - Math.min(1, v.t / fall)),
  });
  if (u) stage.spurt({ ...v, t: u }, v.x - 14, CURB - 84);
}

/** From standing to lying without falling over in between. */
function melted(stage: Slab, v: Victim) {
  const sink = 0.13;
  if (v.t < sink) {
    stage.stand(v.part, v.x, 84, 0, 1 - 0.82 * (v.t / sink));
    return;
  }
  const u = v.t - sink;
  const spread = 0.55 + 0.45 * smoothStep(0, 0.16, u);
  const squash = settle(u, -0.34);
  stage.act('mayhem-puddle', v.x, 158 * spread, { t: v.t, squash });
}

/** The boots were on their way somewhere and see no reason to stop. */
function strolled(stage: Slab, v: Victim) {
  const pace = Math.min(v.t, 2.4) * 8.5;
  const step = Math.sin(pace);
  stage.act('mayhem-boots', v.x + pace * 13, 100, {
    t: v.t,
    lean: step * 0.17,
    squash: settle(v.t),
    lift: v.t < 2.4 ? Math.abs(Math.cos(pace)) * 9 : 0,
  });
  stage.haunt(v);
}

/** Loves the show. Has not yet missed the head. */
function applauded(stage: Slab, v: Victim) {
  const sway = Math.sin(v.t * 10.5) * 0.05;
  const squash = settle(v.t) + Math.sin(v.t * 21) * 0.03;
  stage.act('mayhem-fountain', v.x, 158, { t: v.t, lean: sway, squash });
  stage.spurt(v, v.x, CURB - 88);
}

/** Turned round once, like a sock. Waves. */
function inverted(stage: Slab, v: Victim) {
  const turned = 0.16;
  if (v.t < turned / 2) {
    const { part, x, t } = v;
    stage.stand(part, x, 88, 0, 1 + (3 * t) / turned);
    return;
  }
  stage.act('mayhem-inside-out', v.x, 164, {
    t: v.t,
    turn: smoothStep(0, 1, (v.t - turned / 2) / turned),
    squash: settle(v.t),
    lean: Math.sin(v.t * 4.5) * 0.05,
  });
}

const FUSE = 0.2;

/** Nobody asked where the rocket was going. It does one loop to show off. */
function launched(stage: Slab, v: Victim) {
  const size = 156;
  if (v.t < FUSE) {
    const lean = -0.2 + Math.sin(v.t * 95) * 0.07;
    stage.act('mayhem-rocket', v.x, size, { t: v.t, lean });
    return;
  }
  const t = v.t - FUSE;
  const loop = smoothStep(0.22, 1, t) * Math.PI * 2;
  const climb = 210 * t + 300 * t * t;
  stage.flyers.print('mayhem-rocket', {
    x: v.x + coasting(t, v.carry * 0.9 + 260, 0.3) + Math.sin(loop) * 120,
    y: CURB - 70 - climb - (1 - Math.cos(loop)) * 120,
    size,
    lean: -0.42 - loop + Math.sin(t * 31) * 0.05,
    squash: 0.9 + 0.05 * Math.sin(t * 43),
    t: v.t,
    mood: 1.2,
  });
}

/** One puff, and somebody is a good deal lighter. */
function reduced(key: string, size: number): Act {
  return (stage, v) => {
    const wobble = Math.sin(v.t * 22) * 0.2 * Math.exp(-v.t * 4);
    const land = 0.5 + 0.5 * smoothStep(0, 1, v.t * 8);
    const squash = settle(v.t, 0.3);
    stage.act(key, v.x, size * land, { t: v.t, lean: wobble, squash });
    stage.haunt(v);
  };
}

/** Runs in small circles with the bucket. The bucket is on fire too. */
function ablaze(stage: Slab, v: Victim) {
  const lap = v.t * 5;
  const beat = v.t * 13;
  stage.flyers.print('mayhem-ablaze', {
    x: v.x + Math.sin(lap) * 96,
    y: CURB - 58 - Math.abs(Math.sin(beat)) * 20,
    size: 146,
    lean: Math.sin(beat) * 0.1,
    squash: 1 + 0.08 * Math.cos(beat * 2),
    turn: Math.cos(lap) > 0 ? -1 : 1,
    t: v.t,
    mood: 1,
  });
}

/** Can happen to anybody, in an order that never repeats itself at once. */
const COLD: readonly Act[] = [
  burst,
  decapitated,
  skewered,
  hurled,
  split,
  melted,
  strolled,
];
const HOT: readonly Act[] = [
  reduced('mayhem-ash', 128),
  ablaze,
  burst,
  reduced('mayhem-skeleton', 150),
];

/** Some deaths were drawn for one kind of animal. */
const OWN: Record<string, { cold: Act; hot: Act }> = {
  goose: { cold: applauded, hot: applauded },
  officeGoose: { cold: applauded, hot: applauded },
  cowFan: { cold: inverted, hot: reduced('mayhem-skeleton', 150) },
  sheep: { cold: launched, hot: ablaze },
};

/** Which death a spectator gets. Neighbours never share one. */
export function demise({ cell, hot }: Casualty, part: string, seed: number) {
  const acts = hot ? HOT : COLD;
  const turn = Math.floor(cell / (hot ? 3 : 5));
  const own = OWN[part];
  if (own && turn % 2) return hot ? own.hot : own.cold;
  const first = Math.floor(noise(seed, 73) * acts.length);
  const next = (((first + turn) % acts.length) + acts.length) % acts.length;
  return acts[next] ?? hurled;
}
