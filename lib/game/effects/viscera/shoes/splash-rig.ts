import type { Wipeout } from '../../../crash/injury/catalogue';
import { smoothStep } from '../../../weather/clock';
import { serialize } from '../foot-mesh';

// The ankle pins the white centre to the ground. The light tops of
// both jets can flip independently while their throats stay joined.
const width = 496;
const height = 160;
const pivot = 177;
const lift = 76;

function influence(points: number[], x: number, y: number) {
  const r = Math.abs(x);
  const side = x < 0 ? -1 : 1;
  const index = x < 0 ? 1 : 3;
  const arm = smoothStep(6, 151, r);
  const edge = arm * smoothStep(109, 206, r);
  const u = x - side * pivot;
  const v = y - lift;
  points.push(Number(arm < 1) + Number(arm > edge) + Number(edge > 0));
  if (arm < 1) points.push(0, x, y, 1 - arm);
  if (arm > edge) points.push(index, u, v, arm - edge);
  if (edge > 0) points.push(index + 1, u, v, edge);
}

function surface(path: string) {
  const xs = [
    0,
    47,
    85,
    119,
    147,
    176,
    207,
    248,
    289,
    320,
    349,
    377,
    411,
    449,
    width,
  ];
  const vertices: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  for (const y of [0, 55, 98, height]) {
    for (const x of xs) {
      const i = uvs.length / 2;
      uvs.push(x / width, y / height);
      influence(vertices, x - width / 2, height - y);
      if (!x || !y) continue;
      const a = i - xs.length;
      triangles.push(a - 1, i, a, a - 1, i - 1, i);
    }
  }
  return {
    type: 'mesh',
    path,
    width,
    height,
    ...serialize({ vertices, uvs, triangles }),
  };
}

// Initial lift, time of recoil in ms, tip rotation and fall for each side.
// The heavier half of the press drags the response slightly out of sync.
type Arc = [number, number, number, number];
const splashes: Record<Wipeout, [Arc, Arc]> = {
  squeeze: [
    [81, 42, 6, 55],
    [85, 69, 7, 59],
  ],
  peeper: [
    [100, 91, 9, 40],
    [91, 65, -7, 55],
  ],
  pilot: [
    [82, 68, 11, 12],
    [89, 57, 12, 20],
  ],
  tongue: [
    [89, 87, -6, 90],
    [93, 55, 8, 74],
  ],
  links: [
    [94, 53, 12, 46],
    [83, 94, 4, 36],
  ],
  escape: [
    [85, 40, 8, 82],
    [100, 84, -5, 39],
  ],
  allergy: [
    [85, 96, 4, 28],
    [81, 68, 11, 12],
  ],
  roast: [
    [91, 81, 7, 19],
    [97, 69, 5, 23],
  ],
  dice: [
    [100, 42, -5, 92],
    [105, 51, 7, 74],
  ],
  bloom: [
    [81, 112, 6, 78],
    [85, 97, 8, 75],
  ],
  twins: [
    [98, 37, 10, 76],
    [82, 86, -7, 40],
  ],
  pinata: [
    [83, 54, 9, 35],
    [89, 72, 10, 50],
  ],
  chomper: [
    [91, 70, 6, 93],
    [97, 41, 12, 69],
  ],
  burger: [
    [82, 96, 10, 84],
    [98, 68, -5, 92],
  ],
  ghost: [
    [80, 103, 8, 4],
    [87, 94, -2, 7],
  ],
};

function arc(side: number, [up, ms, angle, drop]: Arc) {
  const t = ms / 1000;
  return {
    translate: [
      { time: 0, x: -5 * side, y: up },
      { time: t, x: 3 * side, y: up + 26 },
      { time: t + 0.063, x: 8 * side, y: up + 23 - drop * 0.45 },
      { time: 0.263, x: 13 * side, y: up + 15 - drop },
    ],
    rotate: [
      { time: 0, value: side * 2 },
      { time: t, value: side * 6 },
      { time: 0.263, value: -side * 4 },
    ],
    scale: [
      { time: 0, x: 0.96, y: 0.95 },
      { time: t, x: 1.02, y: 1.09 },
      { time: 0.263, x: 0.91, y: 0.73 },
    ],
    tip: {
      rotate: [
        { time: 0, value: -side * angle * 0.47 },
        { time: t + 0.031, value: side * angle },
        { time: 0.263, value: -side * angle },
      ],
    },
  };
}

/** The same booked performance drives the frozen frame and every seek. */
export function spurt(id: Wipeout) {
  const [a, b] = splashes[id];
  const { tip: splashL, ...left } = arc(-1, a);
  const { tip: splashR, ...right } = arc(1, b);
  return { bones: { left, right, splashL, splashR } };
}

/** The two jets share one weighted skin and a single draw. */
export function splashRig(id: Wipeout) {
  const path = 'wipeout-' + id + '-13';
  return {
    skeleton: {
      spine: '4.2.00',
      x: -width / 2,
      y: 0,
      width,
      height,
      images: './images/',
    },
    bones: [
      { name: 'root' },
      { name: 'left', parent: 'root', x: -pivot, y: lift },
      { name: 'splashL', parent: 'left' },
      { name: 'right', parent: 'root', x: pivot, y: lift },
      { name: 'splashR', parent: 'right' },
    ],
    slots: [{ name: 'jet', bone: 'root', attachment: 'splash' }],
    skins: [
      { name: 'default', attachments: { jet: { splash: surface(path) } } },
    ],
    animations: { hit: spurt(id) },
  };
}
