import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Bead, Pour } from './pour';

/** Cartoon liquid is in a hurry to come down again. */
const GRAVITY = 2600;
const FLOOR = -3;

/** A nozzle that opens once. */
export interface Jet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  girth: number;
  start: number;
  /** Seconds until it runs dry. */
  open: number;
  nodes: number;
  seed: number;
  /** A loose hose. Radians it swings to each side. */
  whip?: number;
  /** Size of the first drop. Everything behind it hangs on a thin neck. */
  head?: number;
}

interface Parcel extends Bead {
  vx: number;
  vy: number;
  age: number;
}

/** Follow a drop until it lies on the road. */
function fall(x: number, y: number, vx: number, vy: number, age: number) {
  const ground =
    (Math.sqrt(vy * vy - 2 * GRAVITY * (y - FLOOR)) - vy) / GRAVITY;
  const t = Math.min(age, ground);
  return {
    x: x + vx * t,
    y: y + vy * t + 0.5 * GRAVITY * t * t,
    vx,
    vy: vy + GRAVITY * t,
    rest: age - ground,
  };
}

/** A single drop thrown at a known time. */
export function toss(
  pour: Pour,
  from: Bead,
  vx: number,
  vy: number,
  age: number,
) {
  if (age <= 0) return;
  const p = fall(from.x, from.y, vx, vy, age);
  const r = from.r * (1 - smoothStep(0, 0.5, p.rest));
  if (p.rest > 0) puddle(pour, p.x, r);
  else pour.drop({ x: p.x, y: p.y, r, flow: from.flow }, p.vx, p.vy);
}

function puddle(pour: Pour, x: number, r: number) {
  const half = r * 1.7;
  const y = FLOOR + r * 0.3;
  pour.link({ x: x - half, y, r: r * 0.5 }, { x: x + half, y, r: r * 0.4 });
}

/** A drop in front, a thin neck behind it and a broad root. */
function waist(j: Jet, u: number, k: number) {
  const lump = 0.8 + 0.4 * noise(j.seed, k + 11);
  if (j.whip) return lump * (0.72 + 0.28 * Math.cos(k * 1.9 + j.seed));
  if (k === 0) return j.head ?? 0.62;
  return (0.24 + 1.2 * Math.pow(u, 1.7)) * lump;
}

/** What left the nozzle `born` seconds after it opened. The first liquid is
 * the fastest, so a jet stretches, thins out and finally beads. */
function parcel(j: Jet, born: number, k: number, age: number): Parcel {
  const u = born / j.open;
  const swing = (j.whip ?? 0) * Math.sin(born * 11 + j.seed);
  const c = Math.cos(swing);
  const s = Math.sin(swing);
  const push = j.whip
    ? 0.84 + 0.16 * Math.cos(born * 21)
    : Math.pow(1 - 0.96 * u, 0.62);
  const vx = (j.vx * c - j.vy * s) * push;
  const vy = (j.vx * s + j.vy * c) * push;
  const flight = age - born;
  const p = fall(j.x, j.y, vx, vy, flight);
  const thin = 1 / Math.sqrt(1 + 1.5 * flight);
  const flat = 1 - 0.5 * smoothStep(0, 0.05, p.rest);
  const dry = 1 - smoothStep(0.1, 0.6, p.rest);
  return {
    ...p,
    age: flight,
    r: j.girth * waist(j, u, k) * thin * flat * dry,
    flow: born * Math.hypot(vx, vy),
  };
}

/** Surface tension. The neck between two lumps snaps and pulls back. */
function neck(pour: Pour, a: Parcel, b: Parcel, seed: number) {
  const at = 0.2 + 0.32 * noise(seed, 71);
  const torn = smoothStep(at, at + 0.12, a.age);
  if (torn === 0) return pour.link(a, b);
  const speed = Math.hypot(a.vx, a.vy, 1);
  const pull = (a.r * (1 + Math.min(1.6, speed / 420))) / speed;
  pour.link(a, {
    x: b.x + (a.x - a.vx * pull - b.x) * torn,
    y: b.y + (a.y - a.vy * pull - b.y) * torn,
    r: b.r * (1 - torn) + a.r * 0.16 * torn,
    flow: b.flow,
  });
}

/** One ballistic strand from its oldest drop back to the nozzle. */
export function squirt(pour: Pour, j: Jet, t: number, life = 1) {
  const age = t - j.start;
  if (age <= 0) return;
  const step = j.open / (j.nodes - 1);
  const poured = Math.min(age, j.open);
  let k = Math.max(0, Math.ceil((age - life) / step));
  let last = parcel(j, k * step, k, age);
  while (k * step < poured - 1e-6) {
    const born = Math.min(poured, ++k * step);
    const next = parcel(j, born, k, age);
    if (last.r > 0.5) neck(pour, last, next, j.seed + k * 13);
    last = next;
  }
}
