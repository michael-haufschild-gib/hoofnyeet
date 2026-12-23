import type { Graphics } from 'pixi.js';
import { KITS } from '../../catalogue/kits';

const line = { width: 2.5, color: 0x512944 };

/** Each of the last six runways kicks up a distinct chip behind the hooves. */
export const fourthSurfaces = {
  morgue: {
    fleck(g: Graphics) {
      g.poly([-9, -5, 4, -10, 10, 3, -1, 10, -8, 5])
        .fill(0x8aeeff)
        .stroke(line);
      g.poly([-6, -3, 1, -7, -2, 4]).fill(0xf1ffff);
    },
    cargo: KITS.morgue.cargo,
    dust: 0xbdedff,
    spark: 0xffae53,
    hop: 10,
    lean: 0.75,
  },
  flume: {
    fleck(g: Graphics) {
      g.circle(0, 0, 9)
        .fill({ color: 0x61d7ee, alpha: 0.4 })
        .stroke({ width: 5, color: line.color });
      g.circle(0, 0, 9).stroke({ width: 3, color: 0x84f0ff });
      g.circle(4, -5, 2).fill(0xffffff);
    },
    cargo: KITS.flume.cargo,
    dust: 0x62ffff,
    spark: 0xffb638,
    hop: 21,
    lean: 0.25,
  },
  aviary: {
    fleck(g: Graphics) {
      g.moveTo(-7, 7)
        .bezierCurveTo(-9, -19, 22, -11, 7, 2)
        .lineTo(-1, 8)
        .fill(0xff9be5)
        .stroke(line);
      g.moveTo(-10, 9).lineTo(4, -3).stroke(line);
    },
    cargo: KITS.aviary.cargo,
    dust: 0xffcff4,
    spark: 0xffcf6a,
    hop: 23,
    lean: 0.2,
  },
  crypt: {
    fleck(g: Graphics) {
      g.roundRect(-9, -7, 18, 15, 4).fill(0xffcf96).stroke(line);
      g.circle(-3, -1, 3).circle(3, -1, 3).fill(0x462644);
      g.rect(-1, 4, 2, 3).fill(0xb65762);
    },
    cargo: KITS.crypt.cargo,
    dust: 0xdba781,
    spark: 0xa5f4c5,
    hop: 12,
    lean: 0.33,
  },
  noon: {
    fleck(g: Graphics) {
      g.star(0, 0, 6, 12, 6).fill(0xffb829).stroke(line);
      g.circle(0, 0, 3).fill(0xffffb0);
    },
    cargo: KITS.noon.cargo,
    dust: 0xb0d6ff,
    spark: 0xff9f40,
    hop: 14,
    lean: 0.56,
  },
  nebula: {
    fleck(g: Graphics) {
      g.ellipse(1, -2, 10, 7).ellipse(-4, 3, 7, 5).fill(0xfffadc).stroke(line);
      g.circle(0, -2, 5).fill(0xfd921a);
      g.circle(2, -4, 2).fill(0xffefa8);
    },
    cargo: KITS.nebula.cargo,
    dust: 0xffc655,
    spark: 0xb8e0ff,
    hop: 22,
    lean: 0.32,
  },
};
