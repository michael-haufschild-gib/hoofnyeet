import type { WorldId } from '../../content';

/** How the skin of a liquid is painted. The numbers belong to the shader. */
const FINISH = {
  blood: 0,
  swirl: 1,
  fizz: 2,
  lava: 3,
  frost: 4,
  cosmos: 5,
  cheese: 6,
  chrome: 7,
  ghost: 8,
} as const;

/** Four paints and a finish. The vein is what is left of somebody. */
export interface Liquid {
  finish: number;
  base: number;
  deep: number;
  shine: number;
  vein: number;
  ink: number;
}

const INK = 0x3a0a20;

function mix(
  finish: keyof typeof FINISH,
  base: number,
  deep: number,
  vein: number,
  shine = 0xfff6e8,
  ink = INK,
): Liquid {
  return { finish: FINISH[finish], base, deep, shine, vein, ink };
}

/** Straight from the horse. */
export const blood = mix('blood', 0xd3121f, 0x76061c, 0xffb3a0);

/** Every course has its own idea of what a horse is filled with. */
const LIQUIDS: Record<WorldId, Liquid> = {
  farm: blood,
  candy: mix('swirl', 0xe51b3c, 0x8f0c32, 0xfff3ea),
  carnival: mix('fizz', 0xb8193f, 0x5d0a35, 0xffb0c4),
  office: mix('blood', 0x24316f, 0x0d1236, 0xd3121f, 0xd8ecff, 0x0a0c24),
  moon: mix('cheese', 0xffc62e, 0xd97a0c, 0xb3121f),
  afterlife: mix('ghost', 0x5de8d2, 0x137b8f, 0xe33950, 0xf2fffb, 0x0c3a4c),
  reef: mix('fizz', 0x7fae2e, 0x3d6418, 0xd8e88a, 0xf9ffd8, 0x1e3312),
  feast: mix('blood', 0x9c4a16, 0x54200a, 0xffd48a),
  jurassic: mix('lava', 0xffa21c, 0x3a1220, 0xfff2a0),
  opera: mix('swirl', 0x9c0f3f, 0x4d0626, 0xe0305a),
  gut: mix('fizz', 0xc3c72a, 0x77780f, 0xd3121f, 0xfdffd0, 0x37360a),
  clock: mix('chrome', 0xb9c4d8, 0x3b4262, 0xd3121f, 0xffffff, 0x1c1836),
  glue: mix('swirl', 0xf4f3e4, 0xa9b8ae, 0xe0364a, 0xffffff, 0x3f4a4a),
  chapel: mix('swirl', 0xd3121f, 0x7a0822, 0xffd9e4),
  vault: mix('blood', 0xe00f1c, 0x7d0416, 0xffd23e),
  radio: mix('fizz', 0x52cf3a, 0x1c7a2c, 0xd9ff9a, 0xf6ffe4, 0x0f3a1c),
  hatchery: mix('blood', 0xffb514, 0xdb6a08, 0xd3121f, 0xfffbe0),
  uranus: mix('cosmos', 0x8a4bff, 0x2c1470, 0xff7ad9, 0xfbe8ff, 0x170a3c),
  morgue: mix('frost', 0xc41a34, 0x5d1240, 0xbdf1ff, 0xffffff, 0x2a1238),
  flume: mix('ghost', 0x4fc3f2, 0x1a6cae, 0xe0233c, 0xffffff, 0x0e3560),
  aviary: blood,
  crypt: mix('chrome', 0x5a1626, 0x16060f, 0xd3121f, 0xffd9c4, 0x0d0308),
  noon: mix('chrome', 0x2c2438, 0x08060e, 0x8a5cff, 0xf4efff, 0x050308),
  nebula: mix('cosmos', 0xe0249a, 0x3b0f6b, 0xffc84a, 0xfff0d8, 0x1c0838),
};

/** What comes out of the bed on this course. */
export function liquidOf(world: WorldId) {
  return LIQUIDS[world];
}
