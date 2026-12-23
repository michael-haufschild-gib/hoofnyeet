// node scripts/art/wipeouts/stage.mjs
// One Spine rig per wreck. The face follows the solver's head transform,
// the ribs and leg have their own physics anchors, and a sprung weighted
// actor survives both the final reveal and the shoe. +Y down on this page.
import { writeFile } from 'node:fs/promises';
import { mesh, keys } from '../special/skeleton.mjs';
import { actors } from './acting.mjs';
import { seconds } from './seconds.mjs';

import { intruders, stragglers } from './entrances.mjs';
import { extras, legs, separate } from './separate.mjs';
import { farewell } from './exits.mjs';
import { imprints } from './imprints.mjs';
import { punchlines } from './punchlines.mjs';
import { retorts } from './retorts.mjs';

const openers = { ...intruders, ...stragglers };
const roles = { ...actors, ...seconds };

// Face width, height, lean, jaw, mane and which way the material escapes.
// The positions are authoring marks at the second contact of each routine.
const poses = {
  squeeze: [1.31, 0.6, 8, 4, -13, -1],
  peeper: [0.92, 1.19, -16, 11, -5, 1],
  pilot: [1.03, 0.94, 21, 3, 8, 1],
  tongue: [1.21, 0.89, 8, 14, -3, 1],
  links: [0.86, 1.18, -21, 15, -7, 1],
  escape: [1.25, 0.81, 4, 10, 4, -1],
  allergy: [1.2, 1.06, -19, -12, -11, 1],
  roast: [1.17, 0.84, -7, 4, 5, -1],
  dice: [0.79, 1.08, -24, 1, 0, 1],
  bloom: [0.88, 1.18, -9, 12, -7, -1],
  twins: [1.25, 0.81, 0, -6, -12, 1],
  pinata: [1.16, 1.12, 11, 16, 5, -1],
  chomper: [0.96, 0.92, -23, 16, -6, 1],
  burger: [1.2, 0.78, -8, 9, -9, 1],
  ghost: [0.94, 1.04, 16, 8, 15, -1],
};

const bones = [
  { name: 'root' },
  { name: 'face', parent: 'root' },
  { name: 'forelock', parent: 'face' },
  { name: 'chin', parent: 'face' },
  { name: 'ribs', parent: 'root', x: -86, y: -61 },
  { name: 'limb', parent: 'root', x: -76, y: -121 },
  { name: 'prop', parent: 'root' },
  { name: 'tip', parent: 'prop' },
  ...extras,
];
const names = ['bruise', 'tear', 'burst', 'stare', 'grit', 'scream'];
const slots = [
  { name: 'ribs', bone: 'ribs', attachment: 'ribs' },
  ...legs.map((name) => ({ name, bone: name, attachment: name })),
  { name: 'face', bone: 'face', attachment: 'stare' },
  { name: 'prop', bone: 'prop' },
];
const flashes = (...poses) => ({
  attachment: poses.map(([time, name]) => ({ time, name })),
});

function joint(peak, angle, value, w = 1, h = 1, lag = 0) {
  const [track] = keys(
    [
      [0, 0, 0, 128, 0],
      [
        peak * 0.51,
        0,
        -value * 0.28,
        128 * (2 - w * 0.45 - 0.55),
        -angle * 0.48,
        128 * (2 - h * 0.45 - 0.55),
      ],
      [peak, 0, value, w * 128, angle, h * 128],
      [
        peak + 82 + lag,
        0,
        -value * 0.62,
        (1.68 - 0.68 * w) * 128,
        -angle * 0.67,
        (1.68 - 0.68 * h) * 128,
      ],
      [
        peak + 223 + lag,
        0,
        value * 0.36,
        (0.66 + 0.34 * w) * 128,
        angle * 0.34,
        (0.66 + 0.34 * h) * 128,
      ],
      [peak + 358 + lag, 0, -value * 0.14, 128, -angle * 0.14, 128],
      [peak + 541 + lag, 0, 0, 128, 0],
    ],
    0,
  );
  return track;
}
function reaction(beat, id, k) {
  const [width, height, angle, jaw, hair, dir] = poses[id];
  return {
    face: joint(
      beat,
      k * angle,
      3 * k,
      1 + (width - 1) * k,
      1 + (height - 1) * k,
    ),
    chin: joint(beat + 24, k * angle * 0.4, jaw * k),
    forelock: joint(beat + 56, k * angle * -0.7, hair * k, 1, 1, 42),
    ribs: joint(
      beat + 38,
      dir * 17 * k,
      k * 2,
      1 + (1 - height) * 0.9 * k,
      1 + (1 - width) * 0.94 * k,
    ),
    limb: joint(
      beat + 101,
      -dir * 27 * k,
      k * 2,
      1 - 0.21 * k,
      1 + 0.23 * k,
      61,
    ),
  };
}

function bendingFor(id) {
  const bending = {};
  for (const [n, name] of names.slice(0, 3).entries()) {
    bending[name] = {
      slots: { face: flashes([0, name]) },
      bones: reaction(57 + 18 * n, id, 0.54 + n * 0.2),
    };
  }
  return bending;
}

function score(id, marks) {
  const [prop, tip] = keys(marks, 0);
  const at = marks.at(-1)[0] / 1000;
  const asset = (i) => 'wipeout-' + id + '-' + i;
  const ink = (index, width, height) => ({ width, height, path: asset(index) });
  const appearances = Object.fromEntries(
    names.map((name, i) => [name, ink(i, 128, 128)]),
  );
  const reveal = {
    bones: { ...reaction(220, id, 1), prop, tip },
    slots: {
      prop: flashes([0, 'prop'], [at, null]),
      face: flashes(
        [0, 'grit'],
        [0.108, 'stare'],
        [0.194, 'scream'],
        [0.337, 'grit'],
        [0.427, 'scream'],
        [0.504, 'stare'],
      ),
    },
  };
  const dir = poses[id][5];
  const [slip, whiplash] = keys(farewell(id, dir), 0);
  const [peek, hinge] = keys([[0, 0, 0, 1], ...openers[id]], 0);
  const imprint = imprints[id] ?? punchlines[id];
  if (!imprint) throw Error('No flattened pose for ' + id);
  return {
    imprint,
    skeleton: {
      spine: '4.2.00',
      x: -160,
      y: -170,
      width: 320,
      height: 320,
      images: './images/',
    },
    bones,
    slots,
    skins: [
      {
        name: 'default',
        attachments: {
          face: {
            ...appearances,
            crunch: ink(10, 128, 128),
            retch: ink(11, 128, 128),
          },
          ribs: {
            ribs: ink(6, 108, 75),
            coat: { path: 'torso', width: 108, height: 75 },
          },
          ...Object.fromEntries(
            legs.map((name) => [
              name,
              {
                [name]: ink(7, 33, 58),
                coat: { path: 'straightLeg', width: 33, height: 58 },
              },
            ]),
          ),
          prop: { prop: mesh(6, 7, asset(8)), answer: mesh(6, 7, asset(12)) },
        },
      },
    ],
    animations: {
      ...bendingFor(id),
      ...retorts(id),
      separate: separate(id),
      reveal,
      descent: {
        bones: { prop: peek, tip: hinge },
        slots: { prop: flashes([0, 'prop']) },
      },
      stomp: {
        bones: { prop: slip, tip: whiplash },
        slots: { prop: flashes([0, 'prop']) },
      },
    },
  };
}
for (const [id, marks] of Object.entries(roles)) {
  await writeFile(
    'assets/source-art/wipeouts/rigs/' + id + '.json',
    JSON.stringify(score(id, marks)) + '\n',
  );
}
