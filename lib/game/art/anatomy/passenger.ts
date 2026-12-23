import {
  anatomyPair as pair,
  anatomyTwist as twist,
  type TiltKey as Turn,
} from './keys';
import type { SkeletonPose } from '../spine/skeleton';

type Track = ConstructorParameters<
  typeof SkeletonPose
>[0]['animations'][string];
// The organ initially strains at its leash, smiles at the audience
// then realises that it is still attached. The heart plays two beats,
// the dog bounces, and the stripped steak wriggles out of its coat.
const turns: Turn[][] = [
  [
    [0, 0],
    [0.17, 17],
    [0.25, -15],
    [0.33, 14],
    [0.424, -21],
    [0.52, 13],
    [0.72, 0],
  ],
  [
    [0, 0],
    [0.1, -33],
    [0.22, 13],
    [0.34, -4],
    [0.52, 19],
    [0.74, -14],
  ],
  [
    [0, 0],
    [0.132, 38],
    [0.237, 5],
    [0.377, -8],
    [0.48, 10],
    [0.74, -41],
  ],
  [
    [0, 0],
    [0.131, 9],
    [0.21, -24],
    [0.353, 7],
    [0.46, -7],
    [0.74, 30],
  ],
  [
    [0, 0],
    [0.13, -29],
    [0.28, 4],
    [0.41, 7],
    [0.54, -6],
    [0.77, -17],
  ],
  [
    [0, 0],
    [0.2, -18],
    [0.27, 12],
    [0.33, -13],
    [0.436, 16],
    [0.66, 4],
  ],
];
/** First escape timeline for organ index 0–5. Its expression changes on the same clock as its joints. */
export function passenger(kind: number): Track {
  const n = kind * 3;
  const sky = [54, 78, 46, 95, 41, 63][kind] ?? 64;
  const span = [68, 89, 99, 61, 77, 94][kind] ?? 74;
  return {
    slots: {
      guest: {
        attachment: [
          { time: 0, name: 'organ' + n },
          { time: 0.132, name: 'organ' + (n + 1) },
          { time: 0.44, name: 'organ' + (n + 2) },
          { time: 0.8, name: null },
        ],
      },
    },
    bones: {
      guest: {
        translate: pair(
          [0, 55, -43],
          [0.091, 32, -18],
          [0.182, 72 - span, sky - 46],
          [0.28, 79 - span, sky - 55],
          [0.416, 72 - span, sky - 39],
          [0.58, 49 - span, sky - 24],
          [0.788, 56, -42],
        ),
        rotate: twist(...(turns[kind] ?? [])),
        scale: pair(
          [0, 0.07, 0.05],
          [0.097, 0.73, 1.19],
          [0.167, 1.19, 0.8],
          [0.247, 1, 1],
          [0.403, 1.01, 1.01],
          [0.469, 0.87, 1.29],
          [0.55, 1.08, 0.97],
          [0.689, 0.95, 1.07],
          [0.8, 0.04, 0.03],
        ),
      },
      brows: {
        rotate: twist([0, 0], [0.19, 13], [0.4, 0], [0.48, -12], [0.64, 0]),
        translate: pair(
          [0, 0, -3],
          [0.185, 0, 4],
          [0.29, 0, -2],
          [0.405, 0, 0],
          [0.47, 0, 7],
          [0.59, 0, 0],
        ),
      },
      chin: {
        scale: pair(
          [0, 1, 1],
          [0.126, 1.06, 0.69],
          [0.238, 1, 1],
          [0.454, 1.14, 1.41],
          [0.56, 1, 0.91],
          [0.693, 1, 1],
        ),
        translate: pair(
          [0, 0, 0],
          [0.15, 0, -5],
          [0.29, 0, 0],
          [0.452, 0, -5],
          [0.57, 0, 0],
        ),
      },
    },
  };
}

// The late reaction reverses the joke. A chef salutes his grill, a
// balloon dog pirouettes, a dinner guest dives back between the teeth.
const exits: [lift: number, arc: number, toss: number, flop: number][] = [
  [66, 74, 18, -12],
  [97, 52, 324, 16],
  [56, 109, -22, 9],
  [104, 70, -68, 38],
  [49, 96, 34, -21],
  [88, 81, -140, 38],
];
/** A returning organ (0–5) shoots out screaming, then grins and dives back in. */
export function returning(kind: number): Track {
  const [lift, arc, toss, flop] = exits[kind] ?? [71, 69, 42, -19];
  const n = kind * 3;
  const shrug = toss > 180 ? 360 : 0;
  return {
    slots: {
      guest: {
        attachment: [
          { time: 0, name: 'organ' + (n + 2) },
          { time: 0.274, name: 'organ' + n },
          { time: 0.39, name: 'organ' + (n + 1) },
          { time: 0.721, name: 'organ' + (n + 2) },
          { time: 0.8, name: null },
        ],
      },
    },
    bones: {
      guest: {
        translate: pair(
          [0, 64, -43],
          [0.08, 71 - arc * 0.47, lift * 0.62 - 46],
          [0.2, 72 - arc, lift - 46],
          [0.32, 56 - arc, lift - 62],
          [0.44, 77 - arc, lift - 77],
          [0.59, 89 - arc, lift - 49],
          [0.67, 101 - arc, lift - 56],
          [0.8, 63, -43],
        ),
        rotate: twist(
          [0, 0],
          [0.209, toss],
          [0.327, shrug + flop],
          [0.442, shrug - flop],
          [0.57, shrug],
          [0.721, shrug + flop * 2],
          [0.8, shrug],
        ),
        scale: pair(
          [0, 0.04, 0.04],
          [0.09, 0.71, 1.21],
          [0.175, 1, 1],
          [0.27, 1.06, 0.87],
          [0.33, 0.83, 1.06],
          [0.42, 1.16, 0.68],
          [0.52, 0.94, 1.18],
          [0.66, 1, 1],
          [0.74, 0.62, 1.2],
          [0.8, 0.02, 0.02],
        ),
      },
      brows: {
        rotate: twist([0, 0], [0.17, 15], [0.32, -15], [0.411, 7], [0.58, 0]),
      },
      chin: {
        translate: pair(
          [0, 0, -5],
          [0.11, 0, 4],
          [0.32, 0, 0],
          [0.44, 0, 5],
          [0.55, 0, -2],
          [0.69, 0, 0],
        ),
      },
    },
  };
}
