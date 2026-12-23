import type { WorldId } from '../../content';
import film from './offcut.json';

type Recipe = [
  hinge: [x: number, y: number],
  socket: [x: number, y: number, size: number, separation?: number],
];

// Coordinates refer to the complete 256px drawing before the second
// part was separated. Profiles only need one eye.
const recipes: Record<WorldId, Recipe> = {
  farm: [
    [92, 83],
    [72, 74, 51],
  ],
  candy: [
    [133, 57],
    [102, 104, 61, 54],
  ],
  carnival: [
    [126, 48],
    [98, 100, 62, 57],
  ],
  office: [
    [126, 91],
    [107, 52, 49, 43],
  ],
  moon: [
    [132, 84],
    [78, 109, 51, 50],
  ],
  afterlife: [
    [118, 22],
    [111, 76, 61],
  ],
  reef: [
    [127, 71],
    [105, 104, 46, 42],
  ],
  feast: [
    [158, 105],
    [96, 119, 72, 66],
  ],
  jurassic: [
    [186, 177],
    [139, 121, 60],
  ],
  opera: [
    [130, 75],
    [115, 88, 43, 39],
  ],
  gut: [
    [128, 114],
    [104, 143, 62, 56],
  ],
  clock: [
    [122, 169],
    [119, 57, 56],
  ],
  glue: [
    [119, 100],
    [110, 161, 45],
  ],
  chapel: [
    [129, 110],
    [111, 121, 41, 37],
  ],
  vault: [
    [120, 184],
    [101, 56, 49, 44],
  ],
  radio: [
    [134, 144],
    [116, 99, 57, 52],
  ],
  hatchery: [
    [130, 60],
    [123, 89, 46],
  ],
  uranus: [
    [79, 168],
    [99, 106, 61, 56],
  ],
  morgue: [
    [198, 41],
    [93, 109, 64, 59],
  ],
  flume: [
    [173, 111],
    [88, 112, 51, 47],
  ],
  aviary: [
    [105, 82],
    [134, 116, 68],
  ],
  crypt: [
    [187, 64],
    [102, 67, 51, 45],
  ],
  noon: [
    [118, 68],
    [87, 101, 50, 45],
  ],
  nebula: [
    [129, 62],
    [99, 106, 59, 53],
  ],
};

const lower = new Set<WorldId>(['jurassic', 'clock', 'vault', 'uranus']);
const blue = new Set<WorldId>([
  'candy',
  'moon',
  'reef',
  'afterlife',
  'opera',
  'chapel',
  'clock',
  'hatchery',
  'morgue',
  'nebula',
]);
const riding = new Set<WorldId>(['farm', 'office', 'radio']);

function bonesFor(
  world: WorldId,
  x: number,
  y: number,
  left: number,
  top: number,
  gap = 0,
) {
  const rides = riding.has(world);
  const dx = left - (rides ? x : 128);
  const dy = (rides ? y : 128) - top;
  return film.bones.map((bone) => {
    switch (bone.name) {
      case 'joint':
        return { ...bone, x: x - 128, y: 128 - y };
      case 'socket':
        return { ...bone, parent: rides ? 'joint' : 'body', x: dx, y: dy };
      case 'farSocket':
        return { ...bone, x: gap };
      default:
        return bone;
    }
  });
}

/** Place each skin on the common squash and eye animation. A jaw swings
 * underneath the skull but a steak's face rides the moving shredder. */
export function offcutRig(world: WorldId) {
  const [[x, y], [left, top, size, gap]] = recipes[world];
  const bones = bonesFor(world, x, y, left, top, gap);
  const layout = film.skins[0]?.attachments;
  if (!layout) throw Error('Missing offcut skin');
  const body = { ...layout.body.body, path: 'offcut-' + world };
  const joint = {
    ...layout.joint.joint,
    path: 'joint-' + world,
    x: 128 - x,
    y: y - (lower.has(world) ? 176 : 80),
  };
  const path = blue.has(world) ? 'eyeball-right' : 'eye';
  const eye = { ...layout.eye.eye, path, width: size, height: size };
  const other = { ...eye, width: size * 0.94, height: size * 0.94 };
  const paired = !!gap;
  const slots = film.slots.filter((slot) => paired || slot.name !== 'other');
  const attachments = {
    body: { body },
    joint: { joint },
    eye: { eye },
    ...(paired ? { other: { other } } : {}),
  };
  const skins = [{ name: 'default', attachments }];
  const animations = {
    pop: film.animations.pop,
    [world]: film.animations[world],
  };
  return {
    paired,
    skeleton: film.skeleton,
    bones,
    slots,
    skins,
    animations,
  };
}
