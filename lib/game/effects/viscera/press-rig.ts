import { smoothStep } from '../../weather/clock';
import { serialize } from './foot-mesh';

const width = 344;
const height = 84;
// Source pixels of the heel, jaw hinge and two extremities. Hold the
// muzzle against the ground independently of the dent in the helmet.
const pins = [
  ['root', 172, 71, 0],
  ['belly', 141, 71, 0],
  ['tail', 87, 52, 0],
  ['hoof', 101, 62, 0],
  ['muzzle', 257, 71, 0],
  ['cap', 250, 35, 4],
  ['tongue', 309, 69, 4],
] as const;

function weights(x: number, y: number) {
  const head = smoothStep(161, 224, x);
  const flap = head * smoothStep(303, 331, x) * smoothStep(60, 76, y);
  const hat = head * smoothStep(48, 18, y);
  const seam = smoothStep(42, 64, x) * smoothStep(48, 67, y);
  const tail = smoothStep(98, 69, x) * (1 - seam);
  const foot = (1 - tail) * smoothStep(125, 69, x) * smoothStep(52, 71, y);
  return [0, 1 - head - tail - foot, tail, foot, head - flap - hat, hat, flap];
}

function attach(vertices: number[], x: number, y: number) {
  const links = weights(x, y);
  vertices.push(links.filter((w) => w > 0).length);
  for (const [index, [, ox, oy]] of pins.entries()) {
    const w = links[index] ?? 0;
    if (w > 0) vertices.push(index, x - ox, oy - y, w);
  }
}

function surface(path: string) {
  const uvs: number[] = [];
  const vertices: number[] = [];
  const triangles: number[] = [];
  const rib = [0, 56, 79, 105, 153, 177, 202, 227, 255, 278, 297, 317, width];
  for (const y of [0, 28, 44, 57, 67, height]) {
    for (const x of rib) {
      const i = uvs.length / 2;
      uvs.push(x / width, y / height);
      attach(vertices, x, y);
      if (!x || !y) continue;
      const previous = i - rib.length;
      triangles.push(previous - 1, i, previous, previous - 1, i - 1, i);
    }
  }
  return {
    type: 'mesh',
    path,
    width,
    height,
    ...serialize({ uvs, vertices, triangles }),
  };
}

const pair = (...keys: [number, number, number][]) =>
  keys.map(([time, x, y]) => ({ time, x, y }));
const turn = (...keys: [number, number][]) =>
  keys.map(([time, value]) => ({ time, value }));

// The centre stays pinned to the hoofprint. The extremities spill out
// either side, the tongue flaps once, then the toe iron presses it again.
const motion = {
  belly: {
    scale: pair(
      [0, 1.04, 0.34],
      [0.081, 1.15, 0.25],
      [0.207, 1, 0.5],
      [0.447, 1, 0.43],
      [0.799, 1, 0.44],
      [0.84, 1.09, 0.236],
      [1.017, 1, 0.37],
    ),
  },
  tail: {
    rotate: turn(
      [0, 3],
      [0.127, -21],
      [0.253, 7],
      [0.325, -8],
      [0.52, 0],
      [0.832, 5],
      [0.91, -13],
      [1.046, 2],
    ),
    translate: pair(
      [0, -1, -6],
      [0.071, -7, -6],
      [0.183, 1, -4],
      [0.457, 0, -6],
      [0.838, -5, -8],
      [1, 0, -6],
    ),
    scale: pair(
      [0, 1, 0.57],
      [0.134, 1, 0.89],
      [0.348, 1, 0.61],
      [0.839, 1, 0.39],
      [1, 1, 0.66],
    ),
  },
  hoof: {
    rotate: turn(
      [0, 6],
      [0.076, -3],
      [0.24, 3],
      [0.527, -1],
      [0.838, 4],
      [1, 0],
    ),
    scale: pair([0, 1, 0.58], [0.19, 1, 0.79], [0.837, 1, 0.47], [1, 1, 0.6]),
  },
  muzzle: {
    translate: pair(
      [0, 0, 0],
      [0.073, 6, -3],
      [0.166, -2, 2],
      [0.314, 0, 0],
      [0.79, 0, 0],
      [0.841, 4, -2],
      [0.974, 0, 0],
    ),
    scale: pair(
      [0, 1, 0.61],
      [0.052, 1.04, 0.56],
      [0.157, 0.96, 0.925],
      [0.277, 1, 0.7],
      [0.375, 1, 0.787],
      [0.705, 1, 0.75],
      [0.84, 1.029, 0.51],
      [0.933, 0.98, 0.81],
      [1.029, 1, 0.736],
    ),
  },
  cap: {
    rotate: turn(
      [0, 0],
      [0.159, 6],
      [0.253, -4],
      [0.361, 0],
      [0.795, 0],
      [0.88, 4],
      [1, 0],
    ),
    translate: pair(
      [0, 0, -5],
      [0.211, 0, 7],
      [0.284, 0, -4],
      [0.37, 0, 0],
      [0.847, 0, -5],
      [0.919, 0, 4],
      [1, 0, 0],
    ),
  },
  tongue: {
    rotate: turn(
      [0, 12],
      [0.118, 38],
      [0.182, -13],
      [0.275, 24],
      [0.41, -3],
      [0.79, 0],
      [0.911, 15],
      [1.01, -4],
    ),
    scale: pair(
      [0, 0.75, 1.09],
      [0.163, 1, 1.1],
      [0.378, 0.95, 1],
      [0.9, 0.89, 1.07],
      [1, 1, 1],
    ),
  },
};

/** Local reactions borrow the same pelvis, hoof and tail tracks. */
export function pressure(imprint?: Partial<typeof motion>) {
  return { bones: imprint ? { ...motion, ...imprint } : motion };
}

/** A continuous weighted Spine 4.2 mesh through both presses. */
export function pressedRig(
  path = 'flatButtercup',
  imprint?: Parameters<typeof pressure>[0],
) {
  const bones = pins.map(([name, x, y, id]) => {
    if (name === 'root') return { name };
    const parent = pins[id];
    return { name, parent: parent[0], x: x - parent[1], y: parent[2] - y };
  });
  const attachments = { pony: { flat: surface(path) } };
  return {
    skeleton: {
      spine: '4.2.00',
      x: -172,
      y: -13,
      width,
      height,
      images: './images/',
    },
    bones,
    slots: [{ name: 'pony', bone: 'belly', attachment: 'flat' }],
    skins: [{ name: 'default', attachments }],
    animations: { press: pressure(imprint) },
  };
}
