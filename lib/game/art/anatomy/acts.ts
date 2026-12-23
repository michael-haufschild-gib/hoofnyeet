import { anatomyPair as pair, anatomyTwist as twist } from './keys';
import { passenger, returning } from './passenger';
import { partTracks } from './seams';
import { cutaways, type Cutaway, type scraps } from '../../crash/injury/atlas';
import type { SkeletonPose } from '../spine/skeleton';

type Part = (typeof scraps)[number];
type Track = ConstructorParameters<
  typeof SkeletonPose
>[0]['animations'][string];
type Squeeze = [number, number];
// Both hanging pieces have their own weighted chains. The angle is
// measured on the first flap. A negative height is never a mirror.
type Cut = {
  below: Part;
  above: Part;
  crush: Squeeze;
  settle: Squeeze;
  twist: number;
  tug: number;
  flap: number;
  spout: number;
  whip: number;
};
function cut(
  below: Part,
  above: Part,
  crush: Squeeze,
  settle: Squeeze,
  twist: number,
  tug: number,
  flap: number,
  spout: number,
  whip: number,
): Cut {
  return { below, above, crush, settle, twist, tug, flap, spout, whip };
}

// Shape at compression, shape after recoil, then the two tearing
// directions. The loose ends overshoot their own joints in succession.
const finales: Record<Cutaway, Cut> = {
  cinder: cut(
    'bacon',
    'fire',
    [0.79, 1.26],
    [0.96, 0.98],
    11,
    10,
    24,
    -15,
    -32,
  ),
  glaze: cut('vein', 'bacon', [0.86, 1.12], [1.03, 0.9], -13, 4, -57, 56, 12),
  grill: cut('chain', 'fire', [1.29, 0.61], [1.09, 0.86], 6, 19, 50, 14, 38),
  fringe: cut('strip', 'hide', [0.77, 1.17], [0.92, 0.92], -5, 22, -19, 88, 9),
  slice: cut('strip', 'shaft', [1.38, 0.79], [1.07, 0.96], 28, 27, 69, -21, 15),
  dice: cut('sinew', 'shaft', [1.09, 1.29], [0.93, 0.91], -19, 18, 32, 51, -6),
  peel: cut('hide', 'hide', [0.83, 1.27], [0.97, 0.94], -27, 19, -59, 62, 67),
  flay: cut('hide', 'jet', [1.24, 0.72], [1.06, 0.94], 21, 22, 89, 22, -62),
  hole: cut('vein', 'jet', [0.89, 0.64], [0.99, 1], -6, 26, 0, 72, 28),
  staple: cut(
    'cord',
    'shaft',
    [0.77, 1.11],
    [0.93, 1.11],
    -23,
    12,
    61,
    -19,
    -5,
  ),
  pleat: cut('shaft', 'chain', [0.51, 1.28], [0.88, 1.05], 17, 25, -22, 39, 17),
  stack: cut('loop', 'jet', [1.38, 0.37], [1.18, 0.61], 1, 16, 82, 13, -9),
  gears: cut('shaft', 'strip', [0.92, 1.06], [1, 0.96], -28, 20, 35, -74, 74),
  bulge: cut('loop', 'vein', [1.24, 1.34], [0.99, 1.13], -8, 21, -18, 52, -28),
  knot: cut('loop', 'cord', [0.69, 1.28], [0.94, 1.04], 42, 26, -39, 13, 88),
  rasp: cut('hide', 'jet', [1.42, 0.52], [1.08, 0.82], -9, 14, 99, 118, 33),
  spin: cut('cord', 'loop', [0.88, 1.13], [0.88, 1.06], 59, 10, 48, 79, 101),
  bite: cut('sinew', 'strip', [1.21, 0.69], [0.97, 1.08], -17, 15, -41, 44, 71),
};
const early = [
  cut('shaft', 'jet', [0.87, 1.11], [1, 1], 12, 16, 18, 35, -21),
  cut('loop', 'jet', [1.29, 0.65], [1, 1], -9, 27, 26, 55, 36),
  cut('chain', 'jet', [0.78, 1.31], [1, 1], -17, 12, 34, 31, 40),
  cut('vein', 'jet', [1.15, 0.83], [1, 1], 8, 20, -23, 11, -10),
  cut('cord', 'vein', [0.84, 1.22], [1, 1], -12, 23, -44, 48, -21),
  cut('hide', 'jet', [1.31, 0.61], [1, 1], 23, 14, 78, 46, 84),
];

function strips(c: Cut) {
  const { flap: f, spout: p, whip: q } = c;
  return {
    seam: {
      rotate: twist(
        [0, 0],
        [0.114, f],
        [0.318, 0.35 * f],
        [0.507, 0.61 * f],
        [0.702, 0.47 * f],
      ),
      scale: pair(
        [0, 0.26, 0.09],
        [0.15, 1, 1.26],
        [0.281, 0.89, 0.77],
        [0.49, 0.9, 0.99],
        [0.72, 0.88, 0.84],
      ),
    },
    fold: {
      rotate: twist(
        [0, 0],
        [0.21, -q],
        [0.36, 0.69 * q],
        [0.57, -0.34 * q],
        [0.77, 0.28 * q],
      ),
    },
    rag: {
      rotate: twist(
        [0, 0],
        [0.17, q],
        [0.31, -q * 0.93],
        [0.51, q * 0.77],
        [0.83, 0.18 * q],
      ),
    },
    pore: {
      rotate: twist(
        [0, p * 0.72],
        [0.112, p],
        [0.3, p - q * 0.29],
        [0.58, p + q * 0.2],
      ),
      scale: pair(
        [0, 0.19, 0.04],
        [0.083, 1.06, 1.5],
        [0.21, 0.89, 0.89],
        [0.317, 0.86, 1.12],
        [0.52, 0.76, 0.68],
      ),
    },
    arc: {
      rotate: twist(
        [0, 0],
        [0.132, q],
        [0.29, -0.41 * q],
        [0.432, 0.25 * q],
        [0.63, -0.11 * q],
      ),
    },
    jet: {
      rotate: twist(
        [0, 0],
        [0.22, q * 0.64],
        [0.417, -q * 0.48],
        [0.59, q * 0.37],
      ),
    },
  };
}
function open(c: Cut, flank: string): Track {
  const {
    twist: r,
    tug: t,
    crush: [x, y],
    settle: [a, b],
  } = c;
  const change = (name: string) => ({ attachment: [{ time: 0, name }] });
  return {
    slots: {
      flank: change(flank),
      ribbon: change(c.below),
      spray: change(c.above),
    },
    bones: {
      ribs: {
        scale: pair(
          [0, 1, 1],
          [0.073, x, y],
          [0.17, 1.27 - 0.27 * x, 1.27 - 0.27 * y],
          [0.305, a * 0.96, b * 1.05],
          [0.48, a, b],
        ),
      },
      rump: {
        rotate: twist([0, 0], [0.1, r], [0.212, -0.31 * r], [0.445, 0]),
        translate: pair(
          [0, 0, 0],
          [0.08, -0.47 * t, 0.27 * t],
          [0.24, 3, 1],
          [0.42, 0, 0],
        ),
      },
      brisket: {
        rotate: twist([0, 0], [0.063, -0.46 * r], [0.186, 0.07 * r], [0.34, 0]),
      },
      belly: {
        translate: pair(
          [0, 0, 0],
          [0.099, 0, -t],
          [0.198, -r * 0.24, 0.37 * t],
          [0.32, 1, -0.24 * t],
          [0.5, 0, 0],
        ),
        scale: pair(
          [0, 1, 1],
          [0.142, 1.29, 1.12],
          [0.279, 0.87, 0.96],
          [0.422, 1, 1],
        ),
      },
      ...strips(c),
      locks: {
        rotate: twist([0, 0], [0.13, -r * 0.48], [0.34, r * 0.81], [0.62, 0]),
      },
      tip: {
        rotate: twist(
          [0, 0],
          [0.167, r],
          [0.378, -r],
          [0.565, 0.4 * r],
          [0.74, 0],
        ),
      },
    },
  };
}

/** Slot and bone timelines for initial wounds, both guest appearances and each late cut. */
export function anatomyTracks() {
  const tracks: Record<string, Track> = {};
  for (const [i, c] of early.entries()) {
    const wound = open(c, 'flank' + (3 * i + 1));
    wound.slots?.flank?.attachment.push({
      time: 0.187,
      name: 'flank' + (3 * i + 2),
    });
    tracks['open' + i] = wound;
    tracks['out' + i] = passenger(i);
    tracks['back' + i] = returning(i);
  }
  for (const name of cutaways) {
    const clip = open(finales[name], name);
    Object.assign(clip.bones, partTracks(name));
    tracks[name] = clip;
  }
  return tracks;
}
