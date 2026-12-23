import { noise } from '../catalogue/escalation';
import dead from './massacre/rigs.json';
import guests from './party/rigs.json';
import rigs from './rigs.json';

/** A linear map around an origin, blended in by the weight of each vertex. */
export interface Bend {
  a: number;
  b: number;
  c: number;
  d: number;
  x: number;
  y: number;
}

type Move = (t: number, by: number, pace: number, lag: number) => Bend;

/** One part of a drawing that can move by itself, in fractions of its size.
 * `reach` is a share of the longest side. */
export interface Joint {
  move: Move;
  x: number;
  y: number;
  reach: number;
  px: number;
  py: number;
  by: number;
  pace: number;
  lag: number;
}

const REST: Bend = { a: 1, b: 0, c: 0, d: 1, x: 0, y: 0 };

function turned(angle: number): Bend {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { a: cos, b: -sin, c: sin, d: cos, x: 0, y: 0 };
}

/** A sine that rushes through the middle and lingers on its poses. */
function posed(x: number) {
  const s = Math.sin(x);
  return Math.sign(s) * Math.abs(s) ** 0.6;
}

function part(x: number) {
  return x - Math.floor(x);
}

/** Held random looks, left and right more than up and down. */
function glance(t: number, by: number, pace: number, lag: number): Bend {
  const beat = Math.floor(t * pace + lag);
  const x = (noise(beat, 11 + Math.round(lag * 7)) - 0.5) * 2 * by;
  const y = (noise(beat, 12 + Math.round(lag * 7)) - 0.5) * by;
  return { ...REST, x, y };
}

const MOVES: Record<string, Move> = {
  /** Heads, limbs and everything on a hinge. */
  swing: (t, by, pace, lag) => turned(by * posed(t * pace + lag)),
  /** A mouth, hinged at its upper lip. */
  gape: (t, by, pace, lag) => {
    const shout = 0.5 + 0.5 * posed(t * pace + lag);
    const width = 1 + 0.12 * (1 - shout);
    return { ...REST, a: width, d: 1.22 - by * (1 - shout) };
  },
  blink: (t, by, pace, lag) => {
    const shut = part(t * pace + lag * 0.37) < 0.09;
    return shut ? { ...REST, a: 1.08, d: 1 - by } : REST;
  },
  glance,
  /** Out of the sockets and back. */
  pop: (t, by, pace, lag) => {
    const beat = part((t * pace + lag) / 6.283);
    const grow = 1 + by * Math.exp(-beat * 3.4) * Math.cos(beat * 21);
    return { ...REST, a: grow, d: grow };
  },
  /** Up with a stretch, down with a squash. */
  hop: (t, by, pace, lag) => {
    const air = Math.abs(Math.sin(t * pace + lag));
    const squash = 1 + 0.16 * air - 0.2 * Math.max(0, 1 - air * 3);
    return { a: 1 / squash, b: 0, c: 0, d: squash, x: 0, y: -by * air };
  },
  /** Wings seen from the front fold towards the body. */
  flap: (t, by, pace, lag) => ({
    ...REST,
    a: 1 - by * (0.5 + 0.5 * posed(t * pace + lag)),
    c: 0.12 * by * Math.sin(t * pace + lag),
  }),
  flame: (t, by, pace, lag) => {
    const lick = Math.sin(t * pace + lag) + 0.6 * Math.sin(t * pace * 1.7);
    const sway = by * 0.7 * Math.sin(t * pace * 0.8 + lag);
    return { ...REST, b: -sway, d: 1 + by * (0.35 + 0.65 * lick) };
  },
  /** Cloth, flags and smoke lean over from the root. */
  sway: (t, by, pace, lag) => ({
    ...REST,
    b: by * Math.sin(t * pace + lag),
    c: by * 0.5 * Math.sin(t * pace * 1.3 + lag + 1),
  }),
  tremble: (t, by, pace, lag) => ({
    ...REST,
    x: by * Math.sin(t * pace + lag),
    y: by * 0.7 * Math.sin(t * pace * 1.37 + lag * 2),
  }),
  /** A drip gets longer, lets go and starts again. */
  drip: (t, by, pace, lag) => {
    const p = part(t * pace + lag * 0.31);
    return { ...REST, d: 1 + by * (p < 0.86 ? p * p : (1 - p) * 4.8) };
  },
};

/** Whether a joint is somebody's mouth. */
export function isJaw({ move }: Pick<Joint, 'move'>) {
  return move === MOVES.gape;
}

/** A mouth around one syllable, from shut to shouting. */
export function syllable(open: number): Bend {
  return { ...REST, a: 1.1 - 0.16 * open, d: 0.4 + 1.1 * open };
}

/** Parts of one drawing take turns, unless a row brings its own lag. */
function joint(name: string, row: readonly number[], turn: number): Joint[] {
  const move = MOVES[name];
  const [x, y, reach, px = 0, py = 0, by = 0, pace = 0, lag = turn] = row;
  if (!move || x === undefined || y === undefined || !reach) return [];
  return [{ move, x, y, reach, px, py, by, pace, lag }];
}

/** Head, eyes, mouth and neck of one performer, features before the head
 * that carries them. */
function face(row: readonly number[], lag: number): Joint[] {
  const [x = 0, y = 0, r = 0, ex = 0, ey = 0, er = 0] = row;
  const [mx = 0, my = 0, mr = 0, nx = x, ny = y + r] = row.slice(6);
  const lip = my - mr * 0.7;
  return [
    ...joint('glance', [ex, ey, er * 0.62, ex, ey, er * 0.16, 1.7], lag),
    ...joint('pop', [ex, ey, er * 1.3, ex, ey, 0.34, 4.1], lag),
    ...joint('blink', [ex, ey, er * 1.15, ex, ey, 0.9, 0.62], lag),
    ...joint('gape', [mx, my, mr * 1.5, mx, lip, 0.75, 11], lag * 1.9),
    ...joint('swing', [x, y, r * 1.35, nx, ny, 0.15, 5.3], lag),
    ...joint('hop', [x, y, r * 1.35, nx, ny, r * 0.16, 5.3], lag + 0.4),
  ];
}

/** Somebody who has seen the horse. The jaw stays down and everything shakes. */
function scream(row: readonly number[], lag: number): Joint[] {
  const [x = 0, y = 0, r = 0, mx = 0, my = 0, mr = 0, nx = x, ny = y] = row;
  return [
    ...joint('gape', [mx, my, mr * 1.4, mx, my - mr, 0.3, 27], lag),
    ...joint('swing', [x, y, r * 1.4, nx, ny, 0.1, 31], lag),
  ];
}

/** An eye on a stalk shoots out of its socket and quivers there. */
function stalk(row: readonly number[], lag: number): Joint[] {
  const [x = 0, y = 0, r = 0, px = x, py = y] = row;
  // Going further than its own size would fold the eye over.
  const own = r / Math.max(r, Math.hypot(x - px, y - py));
  return [
    ...joint('pop', [x, y, r * 1.8, px, py, 0.8 * own, 8], lag * 0.3),
    ...joint('swing', [x, y, r * 1.8, px, py, 0.36 * own, 23], lag),
  ];
}

type Part = (row: readonly number[], lag: number) => Joint[];
const PARTS: Record<string, Part> = {
  faces: face,
  screams: scream,
  stalks: stalk,
};

type Sheet = Record<string, Record<string, readonly (readonly number[])[]>>;
const sheet: Sheet = { ...rigs, ...guests, ...dead };

/** Every movable part of one drawing, innermost first. */
export function joints(drawing: string): readonly Joint[] {
  const parts = sheet[drawing] ?? {};
  return Object.entries(parts).flatMap(([name, rows]) => {
    const build: Part = PARTS[name] ?? ((row, lag) => joint(name, row, lag));
    return rows.flatMap((row, i) => build(row, i * 1.9));
  });
}

/** Drops that have just let go of a drawing, in fractions of its size, with
 * the seconds since they did. */
export function leaks(drawing: string, t: number) {
  return joints(drawing)
    .filter(({ move }) => move === MOVES.drip)
    .map(({ x, y, reach, pace, lag }) => ({
      x,
      y: y + reach * 0.6,
      age: ((part(t * pace + lag * 0.31) + 0.14) % 1) / pace,
      reach,
    }));
}
