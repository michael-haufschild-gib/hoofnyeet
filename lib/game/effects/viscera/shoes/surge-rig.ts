import { smoothStep } from '../../../weather/clock';
import { serialize } from '../foot-mesh';

// Both paintings already live on the pulp sheet. Rig the red fan from
// its bottom lip and the pool from its high-water line. The left and
// right crests break at different times. Nothing pulls the base loose.
const size = 192;
const ribs = [0, 18, 38, 61, 72, 89, 97, 108, 124, 139, 158, 174, size];

function weight(out: number[], x: number, y: number, pool: boolean) {
  const arm = smoothStep(pool ? 3 : 8, pool ? 22 : 61, Math.abs(x));
  const mix = pool ? smoothStep(-31, -56, y) : 1;
  const middle = pool ? 5 : 1;
  const side = middle + (x < 0 ? 1 : 2);
  const edge = arm * mix;
  out.push(Number(mix < 1) + Number(mix > edge) + Number(edge > 0));
  if (mix < 1) out.push(4, x, y, 1 - mix);
  if (mix > edge) out.push(middle, x, y, mix - edge);
  if (edge) out.push(side, x, y, edge);
}

function sheet(path: string, floor: number, rows: number[]) {
  const vertices: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  for (const y of rows) {
    for (const x of ribs) {
      const i = uvs.length / 2;
      uvs.push(x / size, y / size);
      weight(vertices, x - size / 2, floor - y, path === 'clot');
      if (!x || !y) continue;
      const above = i - ribs.length;
      triangles.push(above - 1, i, above, above - 1, i - 1, i);
    }
  }
  return {
    type: 'mesh',
    path,
    width: size,
    height: size,
    ...serialize({ vertices, uvs, triangles }),
  };
}

const scale = (...keys: [number, number][]) =>
  keys.map(([time, y]) => ({ time, x: 1, y }));

// The first key is already at full pressure when the hit-stop arrives.
// Keep the thinner second jet in lockstep with the squash of the toe.
const blast = {
  fan: {
    scale: [
      { time: 0, x: 0.967, y: 1.18 },
      { time: 0.093, x: 1.037, y: 1.17 },
      { time: 0.237, x: 1.138, y: 0.795 },
      { time: 0.394, x: 1.17, y: 0.09 },
      { time: 0.837, x: 0.833, y: 0.63 },
      { time: 0.888, x: 1.08, y: 0.92 },
      { time: 1.052, x: 1.1, y: 0.08 },
    ],
  },
  crestL: {
    scale: scale(
      [0, 1.42],
      [0.065, 1.91],
      [0.128, 1.71],
      [0.288, 0.63],
      [0.837, 1.21],
    ),
  },
  crestR: {
    scale: scale(
      [0, 1.67],
      [0.113, 2.03],
      [0.195, 1.83],
      [0.365, 0.71],
      [0.837, 1.43],
    ),
  },
  pool: {
    scale: [
      { time: 0, x: 0.873, y: 0.89 },
      { time: 0.097, x: 1.08, y: 1.15 },
      { time: 0.225, x: 0.974, y: 0.83 },
      { time: 0.382, x: 1.031, y: 0.91 },
      { time: 0.81, x: 1.05, y: 0.843 },
      { time: 0.852, x: 1.14, y: 1.08 },
      { time: 1.06, x: 1.16, y: 0.947 },
    ],
  },
  runnel: {
    scale: scale(
      [0, 1.2],
      [0.168, 0.93],
      [0.408, 1.43],
      [0.802, 1.89],
      [0.928, 2.18],
    ),
  },
  dripL: {
    scale: scale(
      [0, 1.31],
      [0.121, 1.64],
      [0.258, 1.28],
      [0.774, 1.99],
      [0.966, 2.24],
    ),
  },
  dripR: {
    scale: scale(
      [0, 1.29],
      [0.221, 1.38],
      [0.525, 1.79],
      [0.776, 1.67],
      [1.014, 2.08],
    ),
  },
};

/** One Spine timeline for the crest behind the foot and the deluge
 * pouring toward the viewer. The boot itself passes between the two. */
export function surgeRig() {
  const back = sheet('bloodCrown', 156, [0, 55, 107, 156, size]);
  const front = sheet('clot', 69, [0, 60, 96, 109, 119, 149, size]);
  return {
    skeleton: {
      spine: '4.2.00',
      width: size,
      height: size,
      images: './images/',
    },
    bones: [
      { name: 'root' },
      { name: 'fan', parent: 'root' },
      { name: 'crestL', parent: 'fan' },
      { name: 'crestR', parent: 'fan' },
      { name: 'pool', parent: 'root' },
      { name: 'runnel', parent: 'pool' },
      { name: 'dripL', parent: 'pool' },
      { name: 'dripR', parent: 'pool' },
    ],
    slots: [
      { name: 'wave', bone: 'fan', attachment: 'back' },
      { name: 'spill', bone: 'pool', attachment: 'front' },
    ],
    skins: [
      { name: 'default', attachments: { wave: { back }, spill: { front } } },
    ],
    animations: { blast: { bones: blast } },
  };
}
