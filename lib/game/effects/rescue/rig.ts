import {
  anatomyPair as pair,
  anatomyTwist as turn,
} from '../../art/anatomy/keys';
import { axle, bodywork, pivot, wheel } from './coachwork';

const bones = [
  { name: 'root' },
  { name: 'cab', parent: 'root', x: pivot, y: axle.radius },
  { name: 'roof', parent: 'cab', y: 144 },
  { name: 'nose', parent: 'root', x: axle.nose, y: axle.radius, scaleX: 0.9 },
  { name: 'front', parent: 'nose' },
  { name: 'tail', parent: 'root', x: axle.tail, y: axle.radius, scaleX: 0.9 },
  { name: 'rear', parent: 'tail' },
  { name: 'pilot', parent: 'cab', x: 19 - pivot, y: 121 - axle.radius },
  { name: 'bill', parent: 'pilot', x: -10, y: 0 },
  { name: 'coat', parent: 'pilot', x: -1, y: -3 },
  { name: 'wing', parent: 'coat', x: -11, y: 2 },
  { name: 'foot', parent: 'coat', x: 4, y: -18 },
  { name: 'wheel', parent: 'pilot', x: 20, y: 1, rotation: 20 },
];

const driver = {
  foot: { foot: { path: 'honchoProp', width: 21, height: 22, rotation: 67 } },
  coat: { coat: { path: 'honchoBody', width: 51, height: 43 } },
  bill: { bill: { path: 'honchoFace', width: 52, height: 66, x: 15, y: 24 } },
  wing: { wing: { path: 'honchoWing', width: 34, height: 49, rotation: -12 } },
};
const slot = (name: string) => ({ name, bone: name, attachment: name });
/** Region slots painted above the three weighted cut-outs. */
export const uniform = Object.keys(driver).map(slot);

// Local keys in Spine's Y-up frame. The two shocks are additive, so the
// short recoil of the first can finish while the second springs the seat.
const ride = {
  cab: {
    translate: pair(
      [0, 0, 0],
      [0.08, 0, 1.8],
      [0.19, 0, -1.4],
      [0.31, 0, 1.1],
      [0.42, 0, 0],
    ),
  },
  roof: {
    translate: pair(
      [0, 0, -1],
      [0.12, -1, 1],
      [0.24, 1, -1],
      [0.34, 0, 1],
      [0.42, 0, -1],
    ),
  },
  bill: { rotate: turn([0, 4], [0.11, -7], [0.22, 3], [0.31, -2], [0.42, 4]) },
  wheel: {
    rotate: turn([0, -11], [0.14, 17], [0.28, -4], [0.38, 5], [0.42, -11]),
  },
};

const brake = {
  roof: {
    translate: pair(
      [0, 0, 0],
      [0.046, 4, -7],
      [0.12, -3, 4],
      [0.21, 1, -2],
      [0.33, 0, 0],
    ),
  },
  pilot: {
    translate: pair([0, 0, 0], [0.058, 9, -7], [0.134, -5, 8], [0.249, 0, 0]),
  },
  bill: {
    rotate: turn([0, 0], [0.064, -29], [0.133, 16], [0.22, 0]),
    scale: pair(
      [0, 1, 1],
      [0.05, 1.11, 0.77],
      [0.143, 0.94, 1.14],
      [0.229, 1, 1],
    ),
  },
  wheel: { rotate: turn([0, 0], [0.056, -34], [0.14, 32], [0.23, 0]) },
};

const ejection = {
  roof: {
    translate: pair(
      [0, 0, 0],
      [0.038, -3, -8],
      [0.116, 3, 6],
      [0.195, -2, -3],
      [0.28, 0, 0],
    ),
  },
  pilot: {
    translate: pair(
      [0, 0, 0],
      [0.037, 3, -9],
      [0.093, -7, 59],
      [0.16, -22, 123],
      [0.24, -46, 166],
      [0.32, -76, 179],
      [0.4, -110, 157],
      [0.51, -164, 82],
      [0.65, -236, -102],
    ),
    rotate: turn(
      [0, 0],
      [0.045, -15],
      [0.13, 28],
      [0.23, 85],
      [0.33, 156],
      [0.43, 231],
      [0.56, 323],
      [0.66, 369],
    ),
    scale: pair(
      [0, 1, 1],
      [0.047, 1.08, 0.75],
      [0.124, 1.16, 1.54],
      [0.26, 1.39, 1.29],
      [0.36, 1.34, 1.36],
      [0.64, 1, 1],
    ),
  },
  bill: {
    rotate: turn(
      [0, 0],
      [0.052, -19],
      [0.1, 24],
      [0.19, -13],
      [0.3, 5],
      [0.42, -16],
      [0.58, 13],
    ),
  },
  wing: {
    rotate: turn(
      [0, 0],
      [0.12, -43],
      [0.19, 48],
      [0.25, -58],
      [0.33, 43],
      [0.4, -44],
      [0.49, 51],
      [0.62, -61],
    ),
  },
  foot: {
    rotate: turn(
      [0, 0],
      [0.12, 41],
      [0.22, -56],
      [0.29, 28],
      [0.39, -58],
      [0.5, 49],
      [0.64, -29],
    ),
  },
  wheel: {
    translate: pair([0, 0, 0], [0.12, 17, 2], [0.31, 56, 20], [0.66, 113, 58]),
    rotate: turn([0, 0], [0.14, -88], [0.3, -204], [0.46, -331], [0.64, -500]),
  },
};

/** Importable Spine 4.2 master. Both tyres and the van share one painting. */
export const ambulanceRig = {
  skeleton: { spine: '4.2.43', x: -128, y: 0, width: 256, height: 226 },
  bones,
  slots: [slot('cab'), slot('front'), slot('rear'), ...uniform],
  skins: [
    {
      name: 'default',
      attachments: {
        cab: { cab: bodywork() },
        front: { front: wheel(4) },
        rear: { rear: wheel(6) },
        ...driver,
      },
    },
  ],
  animations: {
    ride: { bones: ride },
    brake: { bones: brake },
    ejection: { bones: ejection },
  },
};
