import type { Foot } from '../../catalogue/shoes/footwear';
import { footMesh } from './foot-mesh';

type Walk = [
  entry: number,
  bend: number,
  pull: number,
  roll: number,
  slide: number,
  collapse: number,
];
// Entry angle, toe bend, ankle tug, swivel (degrees), horizontal
// travel (source pixels), and the delay in the heel or upper (seconds).
const walk: Record<Foot, Walk> = {
  farm: [8, 7, -23, 4, -3, 0.08],
  candy: [-14, 17, 20, -6, 8, 0.03],
  carnival: [-24, 32, 22, 10, -8, 0.09],
  office: [13, 7, -8, -10, -21, 0.04],
  moon: [18, 15, 5, 11, 19, 0.11],
  afterlife: [-17, 16, 19, -8, 15, 0.06],
  reef: [-25, 49, -25, 9, 9, 0.09],
  feast: [8, 21, -12, -5, 7, 0.041],
  jurassic: [-34, 12, -10, -6, -8, 0.029],
  opera: [-43, 25, 29, -21, 12, 0.065],
  gut: [25, 21, -14, -9, 16, 0.041],
  clock: [-7, 26, 14, 11, -9, 0.087],
  glue: [11, 15, -19, 5, 12, 0.058],
  chapel: [23, 19, 12, 11, -30, 0.03],
  vault: [16, 9, -5, 2, -4, 0.011],
  radio: [-15, 28, 16, -10, -46, 0.034],
  hatchery: [-13, 12, -17, -8, 11, 0.035],
  uranus: [27, 24, -16, 8, -15, 0.091],
  morgue: [15, 9, 8, 6, 9, 0.05],
  flume: [-22, 17, -14, 8, 20, 0.075],
  aviary: [-29, 11, 18, -5, 17, 0.048],
  crypt: [7, 12, 13, -7, -14, 0.056],
  noon: [25, 25, -12, 12, -5, 0.049],
  nebula: [-6, 17, -16, -4, 8, 0.068],
  pigeon: [-19, 8, 16, 5, -25, 0.03],
  zombie: [23, 14, -11, -14, 12, 0.07],
  flakes: [28, 11, 21, 14, 6, 0.024],
  director: [-14, 16, -24, -8, -13, 0.081],
  executive: [16, 18, 16, -2, 16, 0.078],
};

const turn = (...keys: [number, number][]) =>
  keys.map(([time, value]) => ({ time, value }));
const pair = (...keys: [number, number, number][]) =>
  keys.map(([time, x, y]) => ({ time, x, y }));
type Joint = {
  rotate?: ReturnType<typeof turn>;
  translate?: ReturnType<typeof pair>;
  scale?: ReturnType<typeof pair>;
};
type Tracks = Record<string, Joint>;

function warning([entry, bend, pull]: Walk): Tracks {
  return {
    tread: {
      rotate: turn(
        [0, -entry * 0.5],
        [0.12, entry],
        [0.205, entry * 1.12],
        [0.258, entry * 0.84],
        [0.3, 0],
      ),
    },
    ankle: {
      rotate: turn(
        [0, pull],
        [0.136, -pull * 0.55],
        [0.23, pull * 0.26],
        [0.3, 0],
      ),
    },
    heel: {
      translate: pair([0, 0, 0], [0.175, 0, entry < 0 ? 17 : 0], [0.3, 0, 0]),
    },
    cap: {
      rotate: turn(
        [0, -bend * 0.4],
        [0.11, bend * 0.52],
        [0.205, -bend * 0.44],
        [0.267, bend * 0.39],
        [0.3, 0],
      ),
    },
    tongue: { rotate: turn([0.04, -12], [0.163, 11], [0.213, -6], [0.3, 0]) },
  };
}

function bearing(id: Foot, [, , pull, roll, slide, delay]: Walk): Joint {
  const shuffle = id === 'radio';
  const point = id === 'opera';
  const bob = point ? 18 : Math.abs(roll) * 0.31;
  return {
    rotate: turn(
      [0, 0],
      [0.072, -2],
      [0.15, 0],
      [0.261, -roll * 0.49],
      [0.42, roll],
      [0.525, shuffle ? 12 : roll * 0.6],
      [0.604, shuffle ? -9 : roll * 0.56],
      [0.706, -roll * 0.37],
      [0.798, 1.5],
      [0.832, 0],
      [0.894, -1],
      [0.975, 0],
    ),
    translate: pair(
      [0, 0, 0],
      [0.11, 0, 0],
      [0.218, -0.31 * slide, -1],
      [0.364, 0.77 * slide, bob],
      [0.491 + delay, shuffle ? -slide * 0.4 : slide, bob * 0.55],
      [0.668, shuffle ? slide * 0.72 : -slide * 0.32, bob * 0.23],
      [0.832, 0, 0],
      [0.879, pull * 0.08, 0],
      [1.02, 0, 0],
    ),
  };
}

function resist(id: Foot, [, , pull, , , lag]: Walk): Joint {
  const stuck = id === 'farm' || id === 'glue';
  const stretch = stuck ? 1.26 : 1.075;
  return {
    rotate: turn(
      [0, 0],
      [0.071 + lag, -pull * 0.57],
      [0.31, pull * 0.52],
      [0.45, pull],
      [0.54 + lag, -pull * 0.41],
      [0.686, pull * 0.28],
      [0.845, 0],
      [0.88, -4],
      [0.975, 0],
    ),
    scale: pair(
      [0, 1, 1],
      [0.065 + lag, 1.07, 0.8],
      [0.208, 0.98, 1.015],
      [0.369, 0.91, stretch],
      [0.427, 0.93, stretch * 0.96],
      [0.539, 1.13, 0.91],
      [0.61, 0.99, 1.06],
      [0.78, 1, 1],
      [0.865, 1.08, 0.84],
      [0.945, 0.985, 1.03],
      [1.018, 1, 1],
    ),
  };
}

function rollToe(id: Foot, bend: number): Joint {
  const fin = id === 'reef';
  const snap = id === 'glue';
  const flex = fin ? 0.68 : 1.03;
  return {
    rotate: turn(
      [0, 0],
      [0.049, bend * 0.4],
      [0.113, -bend * 0.28],
      [0.205, bend * 0.29],
      [0.308, bend],
      [0.411, -bend * 0.34],
      [0.493, snap ? 35 : bend * 0.29],
      [0.52, bend * 0.46],
      [0.656, bend * 0.22],
      [0.772, bend * 0.42],
      [0.837, -bend * 0.07],
      [0.892, bend * 0.21],
      [0.994, 0],
    ),
    translate: pair(
      [0, 0, 0],
      [0.069, 6, -2],
      [0.154, 0, 0],
      [0.291, fin ? -35 : -5, bend * 0.42],
      [0.403, fin ? 14 : 4, 1],
      [0.496, snap ? -26 : 1, snap ? 15 : 3],
      [0.61, -2, bend * 0.37],
      [0.72, 3, bend * 0.72],
      [0.834, 0, 0],
      [1, 0, 0],
    ),
    scale: pair(
      [0, 1, 1],
      [0.063, 1.09, 0.83],
      [0.298, flex, fin ? 1.44 : 1.08],
      [0.397, 1.12, 0.96],
      [0.5, snap ? 0.55 : 1, snap ? 1.16 : 1],
      [0.566, snap ? 1.17 : 1, 1],
      [0.841, 1.12, 0.8],
      [0.943, 1, 1],
    ),
  };
}

function landed(id: Foot, steps: Walk): Tracks {
  const [, bend, pull, roll, , lag] = steps;
  const sole = id === 'glue' ? 29 : 6;
  const heel = id === 'opera' ? 54 : bend * 0.54;
  return {
    tread: bearing(id, steps),
    heel: {
      rotate: turn(
        [0, 0],
        [0.084 + lag, 3],
        [0.185, 0],
        [0.351, -roll],
        [0.442, -roll * 0.72],
        [0.535, roll * 0.4],
        [0.746, 0],
        [0.901, -2],
        [1, 0],
      ),
      translate: pair(
        [0, 0, 0],
        [0.069, -5, 0],
        [0.168, 1, 0],
        [0.321, 1, heel],
        [0.447, 1, heel * 0.78],
        [0.58, -4, heel * 0.53],
        [0.72, 0, heel * 0.72],
        [0.819, 0, 0],
        [1, 0, 0],
      ),
    },
    ankle: resist(id, steps),
    ball: {
      translate: pair(
        [0, 0, 0],
        [0.22, 0, 1],
        [0.372, -3, sole],
        [0.51, 1, sole * 0.78],
        [0.63, -1, 0],
        [0.764, 1, 6],
        [0.83, 0, 0],
      ),
    },
    cap: rollToe(id, bend),
    tongue: {
      rotate: turn(
        [0, 0],
        [0.115, -pull * 0.75],
        [0.215, pull * 0.27],
        [0.45, -pull],
        [0.587, pull * 0.42],
        [0.653, -pull * 0.21],
        [0.87, pull * 0.49],
        [0.992, 0],
      ),
      translate: pair(
        [0, 0, 0],
        [0.069 + lag, 0, -16],
        [0.221, 0, 0],
        [0.429, -9, sole],
        [0.54, 2, sole * 0.65],
        [0.673, 0, 0],
        [0.85, 0, -13],
        [0.942, 0, 3],
        [1, 0, 0],
      ),
    },
  };
}

function digit(id: Foot, i: number, n: number): Joint {
  const far = i === n - 1;
  const delay = 0.023 * i;
  const spread = i - (n - 1) * 0.5;
  const kick = 13 + i * 2;
  const lift = id === 'jurassic' && far ? -25 : kick;
  const curl = id === 'hatchery' || id === 'aviary' ? -18 : 11;
  return {
    rotate: turn(
      [0, 0],
      [0.067, spread * 3.8],
      [0.147 + delay, spread * 0.6],
      [0.228 + delay, lift],
      [0.361 + delay, -curl * 0.86],
      [0.52 + delay, curl],
      [0.602 + delay, -curl * 0.64],
      [0.778, 7],
      [0.835, -1],
      [0.91, 1.5],
      [0.984, 0],
    ),
    translate: pair(
      [0, 0, 0],
      [0.068, spread * 2.9, 1],
      [0.159 + delay, spread * 1.3, 3],
      [0.281 + delay, spread * 1.5, lift],
      [0.427 + delay, 0, 0],
      [0.531 + delay, 0, lift * 0.74],
      [0.668 + delay, -spread * 1.1, 1],
      [0.83, 0, 0],
      [1, 0, 0],
    ),
  };
}

function flex(id: Foot, windup: Tracks, plant: Tracks, n: number) {
  for (let i = 0; i < n; i++) {
    const name = 'digit' + i;
    const curl = id === 'gut' && i === n - 1 ? 24 : 12 - i;
    windup[name] = {
      rotate: turn(
        [0, 0],
        [0.11 + i * 0.01, curl],
        [0.18 + i * 0.01, -curl * 1.18],
        [0.279, curl * 0.31],
        [0.3, 0],
      ),
    };
    plant[name] = digit(id, i, n);
  }
}

/** A complete, importable Spine 4.2 weighted foot in its setup skin.
 * Windup is sampled in crash seconds. Plant starts on verified contact. */
export function footRig(id: Foot) {
  const { mesh, bones, digits } = footMesh(id);
  const steps = walk[id];
  const windup = warning(steps);
  const plant = landed(id, steps);
  flex(id, windup, plant, digits);
  return {
    skeleton: {
      spine: '4.2.00',
      x: -128,
      y: -8,
      width: 256,
      height: 256,
      images: './images/',
    },
    bones,
    slots: [{ name: 'shoe', bone: 'tread', attachment: 'shoe' }],
    skins: [{ name: 'default', attachments: { shoe: { shoe: mesh } } }],
    animations: { windup: { bones: windup }, plant: { bones: plant } },
  };
}
