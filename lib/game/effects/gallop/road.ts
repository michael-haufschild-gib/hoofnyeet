import { Graphics } from 'pixi.js';
import { KITS, type KitCargo } from '../../catalogue/kits';
import type cargo from '../../art/cargo-frames.json';
import type { WorldId } from '../../content';
import { INK } from '../../crew/ink';

interface Surface {
  cargo: keyof typeof cargo | KitCargo;
  dust: number;
  spark: number;
  hop: number;
  lean: number;
  fleck: (g: Graphics) => void;
}

/** The faster the pony, the more of this course sticks to its heels. */
export const SURFACE: Record<WorldId, Surface> = {
  farm: {
    fleck: hay,
    cargo: 'panicEgg',
    dust: 0xffedb0,
    spark: 0xffb536,
    hop: 5,
    lean: 0.24,
  },
  candy: {
    fleck: sprinkles,
    cargo: 'frosty',
    dust: 0xffc9e8,
    spark: 0xff689e,
    hop: 7,
    lean: 0.55,
  },
  carnival: {
    fleck: star,
    cargo: 'beachBall',
    dust: 0xfff6b1,
    spark: 0xff7549,
    hop: 13,
    lean: 0.46,
  },
  office: {
    fleck: memo,
    cargo: 'stamp',
    dust: 0xc8f3ff,
    spark: 0x7adfff,
    hop: 3,
    lean: 0.13,
  },
  moon: {
    fleck: crater,
    cargo: 'wedge',
    dust: 0xd8ccff,
    spark: 0xffdf57,
    hop: 11,
    lean: 0.18,
  },
  afterlife: {
    fleck: foam,
    cargo: 'soap',
    dust: 0xb3ffeb,
    spark: 0x54ebff,
    hop: 4,
    lean: 0.32,
  },
  reef: {
    fleck: pearl,
    cargo: KITS.reef.cargo,
    dust: 0xaffffc,
    spark: 0x3ae5c5,
    hop: 9,
    lean: 0.34,
  },
  feast: {
    fleck: pat,
    cargo: KITS.feast.cargo,
    dust: 0xffddae,
    spark: 0xf9983a,
    hop: 3,
    lean: 0.21,
  },
  jurassic: {
    fleck: fern,
    cargo: KITS.jurassic.cargo,
    dust: 0xedffa5,
    spark: 0xa4db38,
    hop: 8,
    lean: 0.35,
  },
  opera: {
    fleck: note,
    cargo: KITS.opera.cargo,
    dust: 0xffb7b3,
    spark: 0xfc634c,
    hop: 12,
    lean: 0.43,
  },
  gut: {
    fleck: ooze,
    cargo: KITS.gut.cargo,
    dust: 0xffc2d8,
    spark: 0xc5ea39,
    hop: 10,
    lean: 0.41,
  },
  clock: {
    fleck: cog,
    cargo: KITS.clock.cargo,
    dust: 0xb9b5ff,
    spark: 0xffc45f,
    hop: 6,
    lean: 0.28,
  },
};

const edge = { color: INK.plum, width: 1.85, miterLimit: 1.4 };

/** A curling cloud with a flat bottom and two layers of reflected light.
 * Only the transforms and course tint change once the path is filled. */
export function roadCloud() {
  const g = new Graphics({ label: 'road-dust' });
  g.context.batchMode = 'batch';
  g.moveTo(21, -1)
    .lineTo(-16, -1)
    .bezierCurveTo(-30, -1, -31, -14, -22, -15)
    .bezierCurveTo(-21, -29, -3, -29, 0, -16)
    .quadraticCurveTo(10, -19, 11, -10)
    .quadraticCurveTo(20, -9, 21, -1)
    .closePath()
    .fill(0xffffff)
    .stroke(edge);
  g.moveTo(-25, -11)
    .quadraticCurveTo(-21, -3, -13, -9)
    .quadraticCurveTo(-5, -2, 4, -6)
    .lineTo(17, -2)
    .lineTo(-15, -2)
    .quadraticCurveTo(-27, -2, -25, -11)
    .fill(0xc49aba);
  g.moveTo(-17, -16)
    .quadraticCurveTo(-13, -24, -7, -19)
    .stroke({ color: 0xfffbf5, width: 2.6 });
  return g;
}

/** Negative local x is behind the runner. Keep the graphic above the lane. */
export function hoofFlash(g: Graphics, color: number) {
  g.poly([
    -34, -2, -19, -6, -30, -17, -10, -10, -15, -23, 0, -10, 10, -19, 8, -9, 24,
    -13, 14, -4, 21, -2,
  ])
    .fill(color)
    .stroke(edge);
  g.poly([
    -21, -3, -11, -5, -16, -10, -6, -7, -8, -15, 0, -6, 14, -9, 8, -3,
  ]).fill(INK.cream);
}

/** Wide boot skid with a split tail. The front edge stays at the kick. */
export function heelFlare(g: Graphics, color: number) {
  g.poly([-3, -1, -63, -1, -31, -7, -76, -15, -29, -13, -50, -25, -18, -17])
    .fill(color)
    .stroke(edge);
  g.poly([
    -7, -4, -43, -4, -21, -8, -49, -13, -19, -11, -33, -18, -16, -13,
  ]).fill(INK.cream);
}

/** Three tapered wind cuts, each anchored at its right-hand tip. */
export function windCut() {
  return new Graphics({ label: 'wind-cut' })
    .poly([-100, 1, -17, -3, 2, 0, -18, 3])
    .fill({ color: INK.plum, alpha: 0.72 })
    .poly([-100, 0, -17, -4, 0, 0, -18, 1])
    .fill(0xffffff);
}

function hay(g: Graphics) {
  g.poly([-10, -7, 9, 3, 6, 8, -12, -2]).fill(0xffc733).stroke(edge);
  g.poly([-5, 6, 4, -10, 8, -7, 0, 8]).fill(0xffee85).stroke(edge);
}

function sprinkles(g: Graphics) {
  g.poly([-8, -7, -5, -10, -2, -7, -2, 4, -5, 6, -8, 4])
    .fill(0xff44a6)
    .stroke(edge);
  g.poly([2, -2, 5, -5, 8, -2, 8, 9, 5, 11, 2, 9]).fill(INK.blue).stroke(edge);
}

function star(g: Graphics) {
  g.star(0, 0, 5, 11, 6).fill(INK.lemon).stroke(edge);
  g.poly([-5, -1, -1, -2, 0, -6, 1, -1]).fill(INK.cream);
}

function memo(g: Graphics) {
  g.poly([-8, -9, 4, -9, 8, -5, 8, 10, -8, 10]).fill(INK.cream).stroke(edge);
  g.poly([3, -8, 3, -4, 7, -4]).fill(0xff957c);
  g.rect(-5, -1, 10, 2).rect(-5, 4, 7, 2).fill(0x807397);
}

function crater(g: Graphics) {
  g.poly([-9, -3, -2, -9, 6, -8, 10, 1, 6, 8, -6, 7])
    .fill(0xcab7ff)
    .stroke(edge);
  g.circle(-2, -3, 3).circle(3, 3, 2).fill(0x7857bc);
}

function foam(g: Graphics) {
  g.circle(-3, 1, 8).fill({ color: INK.blue, alpha: 0.77 }).stroke(edge);
  g.poly([-9, -2, -6, -5, -4, -3, -7, 0]).fill(INK.cream);
}

function pearl(g: Graphics) {
  g.circle(0, 0, 9).fill(0xdae6ff).stroke(edge);
  g.ellipse(-3, -3, 4, 3).fill(INK.cream);
  g.circle(4, 3, 2).fill(0xcd75c9);
}

function pat(g: Graphics) {
  g.poly([-10, 0, -3, -6, 10, -4, 10, 3, 3, 8, -10, 6])
    .fill(0xffb11c)
    .stroke(edge);
  g.poly([-9, 0, -3, -5, 9, -4, 2, 1]).fill(0xfff89e);
}

function fern(g: Graphics) {
  g.poly([-8, 9, -8, -1, -4, 2, -4, -7, 0, -4, 6, -11, 7, -2, 2, 0, 6, 4])
    .fill(0xcded44)
    .stroke(edge);
  g.moveTo(-6, 6).lineTo(3, -4).stroke({ color: 0x549854, width: 2 });
}

function note(g: Graphics) {
  g.poly([0, 5, 0, -10, 9, -7, 10, -2, 4, -5, 4, 5])
    .fill(INK.lemon)
    .stroke(edge);
  g.ellipse(-1, 5, 5, 4).fill(INK.lemon).stroke(edge);
}

function ooze(g: Graphics) {
  g.moveTo(-5, 7)
    .quadraticCurveTo(-13, 2, -1, -9)
    .quadraticCurveTo(14, 5, 1, 9)
    .closePath()
    .fill(0xbafa4a)
    .stroke(edge);
  g.ellipse(-3, -1, 2, 4).fill(INK.cream);
}

function cog(g: Graphics) {
  g.star(0, 0, 8, 11, 7).fill(0xffb946).stroke(edge);
  g.circle(0, 0, 3).fill(INK.plum);
}
