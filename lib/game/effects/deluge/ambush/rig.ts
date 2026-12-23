import {
  anatomyPair as pair,
  anatomyTwist as turn,
} from '../../../art/anatomy/keys';
import { gout } from '../../../acts/crossing';
import { smoothStep } from '../../../weather/clock';
import { serialize } from '../../viscera/foot-mesh';
import { BITERS, CELL } from '../ink';

const half = CELL / 2;
const pins = [
  ['root', 0, 0],
  ['cheeks', 0, 0],
  ['crown', -23, 12],
  ['jaw', -23, -13],
  ['rump', -36, 0],
] as const;

// The hinge is behind the smile. The tip of the drill, beak or straw
// rides the crown, while the bottom lip has its own delayed follow-through.
function link(vertices: number[], x: number, y: number) {
  const back = smoothStep(-22, -58, x);
  const hinge = smoothStep(-22, 44, x);
  const brow = smoothStep(-19, 3, y);
  const weights = [0, 1 - back - hinge, hinge * brow, hinge * (1 - brow), back];
  vertices.push(weights.filter((w) => w > 0).length);
  for (const [i, [, ox, oy]] of pins.entries()) {
    const w = weights[i] ?? 0;
    if (w > 0) vertices.push(i, x - ox, y - oy, w);
  }
}

function skin() {
  const uvs: number[] = [],
    triangles: number[] = [],
    vertices: number[] = [];
  const folds = [-half, -60, -36, -22, -11, 0, 15, 36, 61, half];
  for (const y of [half, 51, 23, 3, -9, -19, -44, -half]) {
    for (const x of folds) {
      const n = uvs.length / 2;
      uvs.push(0.5 + x / CELL, 0.5 - y / CELL);
      link(vertices, x, y);
      if (x === -half || y === half) continue;
      const prev = n - folds.length;
      triangles.push(prev - 1, n, prev, prev - 1, n - 1, n);
    }
  }
  return {
    type: 'mesh',
    width: CELL,
    height: CELL,
    ...serialize({ uvs, triangles, vertices }),
  };
}

const bite = gout.rise;

// The drill winds back, the straw sucks in and the lower jaw of the
// dentures chatters twice before locking. Positive reach extends the nose.
const appetites = [
  [16, 5, 10, 0.14, 8],
  [3, 22, -13, 0.29, 12],
  [15, 9, -6, 0.22, 18],
  [2, 17, 11, 0.41, 25],
  [12, 7, -8, 0.18, 16],
  [13, 4, 13, 0.26, 7],
] as const;

function chatter(drop: number, gape: number, reach: number) {
  return {
    rotate: turn(
      [0, -3],
      [0.2, 6],
      [0.37, 0],
      [0.51, gape * 0.67],
      [0.63, gape * 0.21],
      [0.78, gape],
      [bite - 0.036, 5],
      [bite + 0.039, -8],
      [drop, 1],
      [drop + 0.25, 5],
      [1.77, 0],
    ),
    translate: pair(
      [0, 0, 0],
      [0.52, 0, 0],
      [0.73, -reach * 0.38, 2],
      [bite, reach, 2],
      [bite + 0.096, -2, 0],
      [drop, reach * 0.37, 1],
      [1.74, 0, 0],
    ),
  };
}

function munch(drop: number, gape: number, reach: number) {
  return {
    rotate: turn(
      [0, 0],
      [0.2, -9],
      [0.36, 4],
      [0.52, -gape],
      [0.65, -gape * 0.28],
      [0.79, -gape],
      [bite - 0.023, -8],
      [bite + 0.033, 6],
      [drop, -3],
      [drop + 0.14, -gape * 0.58],
      [drop + 0.29, 3],
      [1.88, 0],
    ),
    translate: pair(
      [0, 0, 0],
      [0.61, -3, -3],
      [bite - 0.011, reach, -2],
      [bite + 0.055, -1, 2],
      [drop, 2, -6],
      [1.82, 0, 0],
    ),
  };
}

function attack(name: string, index: number) {
  const [gape, reach, toss, hold, inflate] = appetites[index] ?? appetites[0];
  const drop = bite + hold;
  const size = inflate * 0.01;
  return {
    slots: {
      snout: {
        attachment: [
          { time: 0, name: name + '-0' },
          { time: 0.44 + index * 0.013, name: name + '-1' },
          { time: bite + 0.047, name: name + '-2' },
        ],
      },
    },
    bones: {
      cheeks: {
        scale: pair(
          [0, 1.22, 0.68],
          [0.17, 0.81, 1.26],
          [0.37, 1.06, 0.96],
          [0.56, 0.89, 1.16],
          [0.74, 0.86, 1.08],
          [bite - 0.03, 1.14, 0.91],
          [bite + 0.049, 0.84, 1.04],
          [drop, 1 + size, 1 + size],
          [drop + 0.18, 0.9, 1.14],
          [drop + 0.38, 1.11, 0.97],
          [1.93, 1, 1],
        ),
        rotate: turn(
          [0, -12],
          [0.19, 16],
          [0.39, -6],
          [0.62, toss],
          [0.84, 0],
          [bite, 0],
          [drop, toss * 0.39],
          [drop + 0.13, -toss * 1.53],
          [1.86, toss],
        ),
      },
      crown: chatter(drop, gape, reach),
      jaw: munch(drop, gape, reach),
      rump: {
        rotate: turn(
          [0, 21],
          [0.15, -13],
          [0.3, 10],
          [0.45, -17],
          [0.6, 18],
          [0.78, -8],
          [bite, 7],
          [bite + 0.12, -19],
          [drop + 0.11, 11],
          [1.81, -6],
        ),
        scale: pair(
          [0, 1, 0.83],
          [0.42, 1, 1.13],
          [bite, 1.14, 0.81],
          [drop, 1, 1.29],
          [1.76, 1, 1],
        ),
      },
    },
  };
}

/** All six airborne ambushes share the same weighted jaw. The printed
 * timeline runs on flight time, so the bite matches the one-shot sound. */
export function biteRig() {
  const box = skin();
  const attachments = Object.fromEntries(
    BITERS.flatMap((name) =>
      [0, 1, 2].map((i) => {
        const path = name + '-' + i;
        return [path, { ...box, path }] as const;
      }),
    ),
  );
  const bones = pins.map(([name, x, y], i) =>
    i ? { name, x, y, parent: i === 1 ? 'root' : 'cheeks' } : { name },
  );
  return {
    skeleton: {
      spine: '4.2.00',
      images: './images/',
      x: -half,
      y: -half,
      width: CELL,
      height: CELL,
    },
    bones,
    slots: [{ name: 'snout', bone: 'cheeks', attachment: BITERS[0] + '-0' }],
    skins: [{ name: 'default', attachments: { snout: attachments } }],
    animations: Object.fromEntries(
      BITERS.map((name, i) => [name, attack(name, i)] as const),
    ),
  };
}
