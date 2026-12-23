import type { Cutaway } from '../../crash/injury/atlas';
import { smoothStep } from '../../weather/clock';

/** Joints shared across cuts, sized for nine independent cubes. */
export const portions = Array.from({ length: 9 }, (_, i) => 'morsel' + i);
type Score = [number[], number[]];
const cuts: Record<Cutaway, Score> = {
  cinder: [[56, 100], [61]],
  glaze: [[], [42, 77]],
  grill: [[], [40]],
  fringe: [[39, 57, 76, 94, 112, 130], []],
  slice: [[59, 91, 123], []],
  dice: [
    [65, 102],
    [32, 60],
  ],
  peel: [[49, 116], [54]],
  flay: [[], [47, 72]],
  hole: [[75], [58]],
  staple: [[85], []],
  pleat: [[58, 81, 104, 128], []],
  stack: [[], [48, 89]],
  gears: [[92], []],
  bulge: [[68], [63]],
  knot: [[84], [56]],
  rasp: [[], [90]],
  spin: [[42, 76, 106], []],
  bite: [[], [66]],
};

function sizes(n: number) {
  if (n <= 1) return 7;
  if (n === 2) return 4;
  return n <= 4 ? 2 : 1;
}

type Tile = ReturnType<typeof tiles>[number];
function tiles(id: Cutaway) {
  const [x, y] = cuts[id];
  const width = [0, ...x, 162],
    height = [0, ...y, 120];
  const result = [];
  for (const [j, top] of height.slice(0, -1).entries()) {
    for (const [i, left] of width.slice(0, -1).entries()) {
      const right = width[i + 1] ?? 162,
        bottom = height[j + 1] ?? 120;
      const down = Math.min(
        sizes(y.length + 1),
        Math.floor(
          99 / ((sizes(x.length + 1) + 1) * (x.length + 1) * (y.length + 1)),
        ) - 1,
      );
      const index: number = result.length;
      result.push({
        name: portions[index] ?? 'ribs',
        i,
        j,
        index,
        left,
        right,
        top,
        bottom,
        across: sizes(x.length + 1),
        down,
        x: ((left + right - 162) * 115) / 324,
        y: (top + bottom - 120) / 3,
      });
    }
  }
  return result;
}

// Follow the slant of the flensing and the bow in each rasher.
// Use a common map along both copies of each contour.
function horizontal(id: Cutaway, x: number, y: number) {
  let u = x;
  if (x > 0 && x < 162) {
    switch (id) {
      case 'staple':
        u += 3 * Math.sin(y * 0.084) - 0.056 * y;
        break;
      case 'gears':
        u += (60 - y) * 0.33 * Math.min(x / 92, (162 - x) / 70);
        break;
      case 'slice':
        u += 2 - 0.068 * y;
        break;
      case 'fringe':
        u += (y - 33) * (x - 85) * 0.0034;
        break;
      case 'pleat':
        u += 8 - (y - 62) ** 2 * 0.006;
        break;
      case 'cinder':
      case 'hole':
        u += 5 * Math.sin(y * 0.16 + x);
        break;
      case 'peel':
        u += (x > 80 ? -1 : 1) * 7 * Math.cos(y * 0.094);
        break;
      case 'bulge':
        u += 0.009 * (y - 62) ** 2 * Math.min(x / 68, (162 - x) / 94);
        break;
      case 'spin':
        u -= 9 * Math.cos((y - 61) * 0.039);
        break;
    }
  }
  return u / 162;
}
function vertical(id: Cutaway, x: number, y: number) {
  let v = y;
  if (y > 0 && y < 120) {
    switch (id) {
      case 'bite':
        v -= 3 * (1 - Math.cos((x - 94) * 0.041));
        break;
      case 'grill':
      case 'glaze':
        v += 6 * Math.sin(x * 0.037 - 1);
        break;
      case 'stack':
        v += 3 * Math.cos((x - 76) * 0.053);
        break;
      case 'peel':
      case 'flay':
      case 'knot':
        v += 6 * Math.sin(x * 0.062 + y);
        break;
      case 'cinder':
      case 'rasp':
        v += 5 * Math.sin(0.18 * x);
        break;
      case 'bulge':
        v += 4 * Math.sin(0.083 * x);
        break;
    }
  }
  return v / 120;
}
function score(id: Cutaway, x: number, y: number) {
  return [horizontal(id, x, y), vertical(id, x, y)] as const;
}

function hinge(id: Cutaway, u: number, v: number) {
  // The teeth, ribbons and smoking crust swing from an uncut root.
  let flex = 0.73;
  if (id === 'fringe') flex *= smoothStep(0.2, 0.89, v);
  if (id === 'spin' || id === 'pleat')
    flex *= 0.42 + 0.58 * Math.abs(0.5 - v) * 2;
  if (id === 'peel') flex *= smoothStep(0.19, 0.42, Math.abs(u - 0.5));
  if (id === 'rasp') flex *= smoothStep(0.22, 0.65, v);
  return flex;
}
/** Regions of a cut and mapping from local fractions to atlas UVs and hinge weights. */
export function tissue(id: Cutaway) {
  return tiles(id).map((tile) => {
    const { left, right, top, bottom } = tile;
    return {
      ...tile,
      point: (s: number, t: number) => {
        const [u, v] = score(
          id,
          left + (right - left) * s,
          top + (bottom - top) * t,
        );
        const flex = hinge(id, u, v);
        return { u, v, flex };
      },
    };
  });
}

// Displacement and rotation of individual portions when the cut opens.
// Coordinates are local to the ribs with +Y towards the hooves.
type Pull = [number, number, number];
type Directions = {
  i: number;
  j: number;
  n: number;
  side: number;
  vertical: number;
  alt: number;
};
const opening: Record<Cutaway, (d: Directions) => Pull> = {
  cinder: ({ i, vertical, alt }) => [
    6 * (i - 1),
    vertical * (6 + alt * 2),
    alt * 13,
  ],
  glaze: ({ j }) => [(j - 1) * 10, (j - 1) * 6, 3 - j * 4],
  grill: ({ vertical }) => [7 * vertical, 14 * vertical, 11 * vertical],
  fringe: ({ i, alt }) => [6 * (i - 3), 9 - 8 * alt, (i - 3) * -4 + alt * 6],
  slice: ({ i, alt }) => [(i - 1.5) * 10, alt * 10, (i - 1.5) * 11],
  dice: ({ i, j, n, alt }) => [
    13 * (i - 1),
    14 * (j - 1),
    n === 4 ? 0 : alt * 19,
  ],
  peel: ({ i, vertical }) => [
    12 * (i - 1),
    vertical * (i === 1 ? 1 : 22),
    vertical * (i - 1) * 36,
  ],
  flay: ({ j, alt }) => [alt * 11, (j - 1) * 10, 9 * (j - 1)],
  hole: ({ side, vertical }) => [9 * side, 9 * vertical, side * vertical * 9],
  staple: ({ side }) => [19 * side, -side * 6, side * 17],
  pleat: ({ i, alt }) => [(i - 2) * 11, alt * 7, alt * 14],
  stack: ({ j, alt }) => [alt * 24, (j - 1) * 13, 8 * (j - 1)],
  gears: ({ side }) => [side * 16, side * 9, side * 19],
  bulge: ({ side, vertical }) => [side * 6, vertical * 12, side * vertical * 9],
  knot: ({ side, vertical }) => [side * 7, vertical * 8, vertical * side * 26],
  rasp: ({ j }) => (j ? [-29, 11, 19] : [1, -3, 0]),
  spin: ({ i, alt }) => [(i - 1.5) * 12, alt * 8, alt * 21],
  bite: ({ vertical }) => [vertical * 4, 22 * vertical, 9 * vertical],
};
function jerk(id: Cutaway, { i, j, index: n }: Tile) {
  return opening[id]({
    i,
    j,
    n,
    side: i ? 1 : -1,
    vertical: j ? 1 : -1,
    alt: n % 2 ? 1 : -1,
  });
}

/** Pivots and offsets in rig pixels, rotation in radians for additive reactions. */
export function segments(id: Cutaway) {
  return tiles(id).map((tile) => {
    const [dx, dy, angle] = jerk(id, tile);
    const { i, j, index, name, x, y } = tile;
    return {
      i,
      j,
      index,
      name,
      x,
      y,
      dx,
      dy,
      rotation: (angle * Math.PI) / 180,
    };
  });
}
/** Spine keys that rotate each fragment around its own moving centre. */
export function partTracks(id: Cutaway) {
  return Object.fromEntries(
    tiles(id).map((t) => {
      const [dx, dy, angle] = jerk(id, t);
      const delay = 0.06 + (t.index % 3) * 0.023;
      const rest =
        id === 'fringe' || id === 'peel' ? 0.58 : id === 'bite' ? 0.12 : 0.34;
      const values = [
        [0, 0],
        [delay, -0.11],
        [delay + 0.105, 1],
        [delay + 0.223, 0.14],
        [delay + 0.314, 0.62],
        [delay + 0.47, rest],
      ] as const;
      const translate = values.map(([time, w]) => {
        const rotation = (w * angle * Math.PI) / 180,
          c = Math.cos(rotation),
          s = Math.sin(rotation);
        return {
          time,
          x: dx * w + t.x * (1 - c) + s * t.y,
          y: -dy * w - t.y * (1 - c) + s * t.x,
        };
      });
      const rotate = values.map(([time, w]) => ({ time, value: -w * angle }));
      return [t.name, { translate, rotate }];
    }),
  );
}
