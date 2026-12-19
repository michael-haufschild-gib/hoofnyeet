import { brass, presto, waltz, tendon } from './cabaret';
import { geyser } from './pressure';
import { treads, mangle } from './treads';
import {
  rinse,
  peg,
  suction,
  lint,
  starch,
  pleats,
  brew,
  plug,
  ticket,
  march,
  lasso,
} from './domestic';
import {
  cardiogram,
  nerve,
  bowels,
  tearduct,
  ivories,
  lipstick,
  procedure,
  drawer,
  inhale,
} from './shows/anatomy';
import { tailoring, finery, lamplight, sparks } from './shows/matinee';
import { donation, rupture, dentistry } from './shows/clinic';
import { takeoff, rackets, downpour, inflation } from './shows/house-calls';
import * as curtain from './shows/curtain';
import * as dining from './shows/dining';
import * as aviary from './shows/aviary';
import * as docket from './shows/docket';
import * as science from './shows/science';
import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Trick } from '../../catalogue/encores/riot';
import { discotheque } from './breakers';
import { harmony, howl } from './singers';
import { type Action, type Scene, link, socket } from './scene';

const jam = [
  'sausage',
  'brain',
  'droplet',
  'eyeball-right',
  'tooth',
  'heart',
  'droplet',
  'bone',
];
const milk = ['cake', 'droplet', 'tooth', 'frosty'];
const water = ['soap', 'swimring', 'frosty', 'quack'];
const plume = ['wing-right', 'wing-left', 'tail', 'wing-left'];
const splinters = ['bone', 'tooth', 'skeletal-front-leg-bent', 'teeth'];
const song = ['tooth', 'quaver', 'tooth', 'quaver', 'quaver'];

/** A ballistic cloth of fruit, tiny organs, molars or notes. Every trajectory
 * has a launch point in the recording. It never asks for the current horse. */
export function spray(d: Scene, parts: readonly string[], kick = 1, count = 9) {
  const { x, y, r, t, alpha, front, cue } = d;
  const n = Math.ceil(count * (0.53 + 0.47 * front.density));
  for (let i = 0; i < n; i++) {
    const z = noise(cue.seed, 87 + i);
    const u = (t - 0.115 * z - 0.012 * i) * 1.33;
    if (u < 0 || u > 1) continue;
    const speed = (0.78 + z * 0.6) * kick;
    const fall = (2.07 * u - 1.53 - z * 0.63) * u;
    const drift = (noise(cue.seed, 41 + i) * 2 - 0.9) * r * speed * u;
    const diameter = r * (0.128 + 0.212 * z);
    const fade = alpha * (1 - smoothStep(0.66, 1, u));
    const part = parts[(i + cue.seed) % parts.length];
    if (part)
      front.print(
        part,
        x + drift,
        y + fall * r * kick,
        diameter,
        9 * u * (i % 2 ? 1 : -1) + z * 6,
        fade,
      );
  }
}

function spill(d: Scene, kind: number, size = 1) {
  const { x, y, r } = d;
  d.lights.paint(d, 'syrup', x, y - r * 0.31 * size, r * size, kind);
  spray(
    d,
    kind === 0 ? jam : kind === 1 ? milk : water,
    1.48 * size,
    kind === 0 ? 14 : 7,
  );
}

const custard: Action = (d) => {
  spill(d, 1, 1.27);
  const p = socket(d);
  if (!p) return;
  const { r, alpha, front, t } = d;
  const slip = p.y + p.h * (-0.3 + 0.79 * t * t);
  front.print(
    'cake',
    p.x,
    slip,
    r * (0.75 + 0.19 * t),
    p.angle * 0.45,
    alpha,
    1,
    0.74 - t * 0.29,
  );
  for (let i = -1; i <= 1; i++) {
    front.print(
      'droplet',
      p.x + i * r * 0.16,
      slip + r * (0.15 + 0.13 * Math.sin(i * 6.47 + t * 10)),
      r * 0.22,
      0,
      alpha,
      1,
      1,
      0xfff4dc,
    );
  }
};

const gravity: Action = (d) => {
  const { x, y, r, age, t, alpha, back, front } = d;
  const swell = smoothStep(0, 0.15, t) * (1 - smoothStep(0.78, 1, t));
  d.lights.paint(d, 'orbit', x, y, r * (0.52 + 0.54 * swell));
  for (let i = 0; i < 9; i++) {
    const u = (age * 0.91 + i / 9) % 1;
    const angle = age * 7.7 + i * 2.44;
    const dx = r * (1.23 - u) * Math.cos(angle);
    const dy = r * (1.11 - u) * Math.sin(angle) * 0.4 + dx * 0.23;
    const part = i % 2 ? 'tooth' : 'droplet';
    const p = dy > 0 ? front : back;
    p.print(
      part,
      x + dx,
      y + dy,
      (1 - u) * r * 0.29,
      angle + 1.79,
      alpha * swell,
    );
  }
};

const mouths: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { x, y, angle } = p;
  const { front, age, r, alpha } = d;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  for (const side of [-1, 1]) {
    const u = -0.277 * r,
      v = r * (side * 0.081 + 0.016);
    front.print(
      'wagonWheel',
      x + c * u - s * v,
      y + s * u + c * v,
      r * 0.162,
      side * age * 19,
      alpha * 0.88,
    );
  }
};
const siren: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, alpha, age, front } = d;
  const x = p.x - 0.24 * r,
    y = p.y - 0.307 * r;
  for (let i = -2; i < 3; i++) {
    const angle = i * 0.53 - 1.94 + Math.sin(13 * age) * 0.27;
    const length = (0.14 + 0.04 * Math.sin(age * 24 + i)) * r;
    const u = x + Math.cos(angle) * r * 0.21,
      v = y + Math.sin(angle) * r * 0.21;
    front.strip(u, v, length, r * 0.039, angle, 0x511737, alpha);
    front.strip(
      u,
      v,
      length * 0.91,
      r * 0.023,
      angle,
      i % 2 ? 0xff5252 : 0xffee80,
      alpha,
    );
  }
};

const coil: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { x, y, r, alpha, back } = d;
  const count = 10;
  const dx = p.x + r * 0.22 - x,
    dy = p.y - y;
  const w = Math.min(0.17 * r, Math.abs(dx) * 0.14);
  for (let i = 0; i < count; i++) {
    const off = i % 2 ? -w : w;
    const px = x + (dx * i) / count,
      py = y + (dy * i) / count + off;
    link(
      back,
      px,
      py,
      dx / count,
      dy / count - 2 * off,
      r * 0.057,
      0x37162e,
      alpha,
    );
    link(
      back,
      px,
      py,
      dx / count,
      dy / count - 2 * off,
      r * 0.031,
      0x81c8db,
      alpha,
    );
  }
};

const tongue: Action = (d) => {
  const hero = socket(d),
    salad = socket(d, 1);
  if (!hero || !salad) return;
  const { front, alpha, r } = d;
  const dx = salad.x - hero.x,
    dy = salad.y - hero.y;
  link(front, hero.x, hero.y, dx, dy, r * 0.61, 0x4b1724, alpha);
  link(front, hero.x, hero.y, dx, dy, r * 0.37, 0xff5180, alpha);
};
const mirrors: Action = (d) => {
  const p = socket(d) ?? d;
  d.lights.paint(d, 'music', p.x, p.y, d.r * 1.46, 1);
  spray(d, ['glitterBall', 'vinyl', 'quaver'], 1.45);
};

const torte: Action = (d) => {
  const p = socket(d);
  if (p)
    d.front.print(
      'cake',
      p.x - d.r * 0.88,
      p.y - d.r * 0.21,
      d.r,
      0.07 - 0.32 * d.t,
      1,
    );
};

const trampoline: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const { r, t, back } = d;
  for (let i = 0; i < 5; i++) {
    back.strip(
      p.x,
      p.y - r * t * (i * 0.27),
      r * 0.6,
      r * 0.059,
      i % 2 ? 0.28 : -0.34,
      0xf9cc6e,
      d.alpha,
    );
  }
};
const fire: Action = (d) => {
  const p = socket(d) ?? d;
  d.lights.paint(d, 'fire', p.x, p.y - d.r * 0.32, d.r * 1.26);
  spray(d, ['bean-propulsion-cloud', 'bone', 'droplet'], 1.19, 6);
};

/** One artist per recorded cue. No actor position survives a seek. */
export const ACTIONS: Record<Trick, Action> = {
  ...curtain,
  geyser,
  treads,
  mangle,
  rinse,
  peg,
  suction,
  lint,
  starch,
  pleats,
  brew,
  plug,
  ticket,
  march,
  lasso,
  cardiogram,
  nerve,
  bowels,
  tearduct,
  ivories,
  lipstick,
  procedure,
  drawer,
  inhale,
  tailoring,
  finery,
  lamplight,
  sparks,
  donation,
  rupture,
  dentistry,
  takeoff,
  rackets,
  downpour,
  inflation,
  ...dining,
  ...aviary,
  ...docket,
  ...science,
  siren,
  brass,
  presto,
  waltz,
  tendon,
  torte,
  coil,
  custard,
  gravity,
  howl,
  harmony,
  discotheque,
  tongue,
  mirrors,
  trampoline,
  fire,
  chopper: mouths,
  mince: (d) => spill(d, 0, 1.34),
  nosebleed: (d) => spill(d, 0, 1),
  fountain: (d) => spill(d, 2, 1.28),
  feathers: (d) => spray(d, plume, 1.71, 13),
  chimes: (d) => spray(d, song, 1.74, 12),
  clatter: (d) => spray(d, splinters, 1.29),
  panic: (d) => spray(d, ['surprisedHead', 'eyeball-up', 'helmet'], 1.61, 6),
  copies: (d) => spray(d, ['stamp', 'offended-head', 'eyeball-right'], 1.8),
  spectres: (d) => spray(d, ['ghost-head', 'ghost', 'bone'], 1.43, 8),
};
