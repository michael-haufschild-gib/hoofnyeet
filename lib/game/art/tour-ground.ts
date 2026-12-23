import { funeralLanes } from './rivals/lane';
import type { Graphics } from 'pixi.js';
import type { KitWorld } from '../catalogue/kits';

type Painter = (g: Graphics, rng: () => number) => void;

// Long stripes share both edges. Every other mark stays inside the tile.
function stripes(g: Graphics, ...bands: [number, number, number][]) {
  for (const [y, h, color] of bands) g.rect(0, y, 1024, h).fill(color);
}

const reef: Painter = (g, rng) => {
  stripes(
    g,
    [0, 62, 0x165565],
    [4, 33, 0x6be6c7],
    [4, 5, 0x4ac6b3],
    [34, 3, 0xc2ffeb],
    [37, 19, 0x279da5],
  );
  for (let x = 32; x < 1024; x += 64) {
    g.moveTo(x - 30, 37)
      .quadraticCurveTo(x, 68, x + 30, 37)
      .fill(0x50d6c5)
      .stroke({ color: 0x155e83, width: 3 });
    g.circle(x, 43, 7).fill(0x316ba4);
    g.circle(x, 41, 5.5).fill(0xffdae6);
    g.circle(x - 2, 39, 2.7).fill(0xfff8fb);
  }
  for (let i = 0; i < 35; i++) {
    const x = 15 + rng() * 940,
      y = 12 + rng() * 18;
    const r = 8 + rng() * 42;
    g.poly([x, y, x + r, y - 2, x + r * 0.61, y + 2, x + 4, y + 3]).fill({
      color: 0xd6fffd,
      alpha: 0.48,
    });
  }
};

const feast: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x6c273b],
    [3, 35, 0xffd996],
    [39, 18, 0xda4851],
    [57, 3, 0xffc251],
  );
  for (let x = 32; x < 1024; x += 64) {
    g.rect(x - 18, 3, 28, 35).fill({ color: 0xf88456, alpha: 0.54 });
    g.rect(x - 23, 39, 47, 17).fill(0xffe9b8);
    g.poly([x - 10, 47, x, 41, x + 10, 47, x, 54]).fill(0xdf6741);
  }
  stripes(g, [13, 16, 0xffae68], [36, 4, 0xa83b3a]);
  for (let x = 32; x < 1024; x += 64) g.rect(x - 18, 13, 28, 16).fill(0xf4834d);
};

const jurassic: Painter = (g, rng) => {
  stripes(
    g,
    [0, 62, 0x545332],
    [3, 43, 0xd2de59],
    [3, 5, 0x99bc37],
    [38, 3, 0xf1ee94],
    [41, 16, 0x82ac30],
  );
  for (let x = 32; x < 1024; x += 64) {
    const y = x % 128 === 32 ? 18 : 28;
    g.poly([
      x - 10,
      y - 3,
      x,
      y - 5,
      x + 8,
      y - 10,
      x + 5,
      y - 3,
      x + 16,
      y,
      x + 6,
      y + 3,
      x + 11,
      y + 9,
      x - 1,
      y + 6,
      x - 10,
      y + 4,
    ]).fill(0x9eb437);
    g.ellipse(x - 4, y + 2, 5, 2).fill(0xdadf67);
    const h = 6 + rng() * 12;
    g.poly([
      x - 30,
      44,
      x - 19,
      37,
      x + 6,
      41,
      x + 25,
      37,
      x + 16,
      47,
      x + 8,
      45 + h,
      x - 8,
      48,
    ]).fill(0x495435);
    g.poly([
      x - 29,
      42,
      x - 16,
      37,
      x + 7,
      39,
      x + 28,
      36,
      x + 13,
      45,
      x + 9,
      42 + h,
      x - 9,
      46,
    ]).fill(0xabc537);
  }
};

const opera: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x381831],
    [3, 31, 0xd52e54],
    [8, 21, 0xf44d53],
    [29, 4, 0xffcb49],
    [37, 21, 0xf4dbaa],
    [37, 17, 0xfff6d3],
  );
  // One octave divides the repeat into seven white keys and five black keys.
  for (let i = 0; i < 28; i++) {
    const x = ((i + 0.5) * 1024) / 28;
    g.rect(x - 1.5, 37, 3, 21).fill(0x6f383e);
    if (i % 7 === 2 || i % 7 === 6) continue;
    g.roundRect(x - 8, 35, 16, 16, 2).fill(0x301c3f);
    g.rect(x - 5, 44, 10, 3).fill(0x674066);
  }
  for (let x = 32; x < 1024; x += 128) {
    g.poly([x - 19, 18, x, 12, x + 19, 18, x, 24]).fill(0xff7961);
    g.circle(x, 18, 3).fill(0xffcc71);
  }
};

const gut: Painter = (g, rng) => {
  stripes(
    g,
    [0, 62, 0x77244b],
    [2, 36, 0xf68792],
    [7, 13, 0xffac9e],
    [37, 3, 0xffccab],
    [44, 11, 0xc84468],
  );
  for (let i = 0; i < 26; i++) {
    const x = 28 + i * 38,
      drip = 7 + rng() * 15;
    g.ellipse(x, 36, 26, 7 + rng() * 7).fill(0x9c295c);
    g.roundRect(x - 7, 34, 18, drip + 3, 8).fill(0x852e54);
    g.roundRect(x - 8, 32, 16, drip + 3, 8).fill(0xbdde35);
    g.ellipse(x, 34, 24, 6 + rng() * 5).fill(0xd8f647);
    g.ellipse(x - 4, 32, 6, 2.3).fill(0xf4ffb0);
  }
};

const clock: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x3b275b],
    [3, 31, 0x9388ce],
    [4, 4, 0xe5b072],
    [9, 4, 0xb6aaf0],
    [34, 8, 0xc06d34],
    [35, 4, 0xffde76],
    [56, 3, 0xbe6e42],
  );
  for (let x = 16; x < 1024; x += 32) {
    const long = x % 128 === 16;
    g.rect(x - 2, 10, 4, long ? 16 : 8).fill(0x5b4a9a);
    g.poly([x - 11, 40, x + 11, 40, x + 6, 51, x - 7, 51]).fill(0xcc7742);
    g.rect(x - 5, 41, 10, 7).fill(0xffc460);
    if (long) g.star(x + 16, 23, 4, 7, 2.5).fill(0xffdd9e);
  }
};

// The belt was marked with hazard stripes until somebody opened the vat.
const glue: Painter = (g, rng) => {
  stripes(
    g,
    [0, 62, 0x254055],
    [3, 35, 0x25938c],
    [8, 22, 0x4fbaaa],
    [33, 5, 0xf0d9a6],
    [40, 17, 0x424157],
    [57, 2, 0xee873a],
  );
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 28, 56, x - 15, 40, x, 40, x - 13, 56]).fill(0xffc242);
    g.poly([x + 4, 56, x + 17, 40, x + 30, 40, x + 17, 56]).fill(0xffc242);
    const h = 10 + rng() * 18;
    g.roundRect(x - 7, 33, 18, h + 2, 8).fill(0x925d4e);
    g.roundRect(x - 8, 31, 16, h, 8).fill(0xfff3cb);
    g.ellipse(x, 35, 25, 5).fill(0xfff3cb);
    g.ellipse(x - 9, 33, 11, 2).fill(0xffffff);
    g.ellipse(x - 3, 20, 10 + rng() * 14, 2).fill(0x7cdbc0);
  }
};

// A piped icing hem on the funeral aisle.
const chapel: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x43244f],
    [3, 35, 0xc04772],
    [7, 24, 0xe9768c],
    [31, 4, 0xffcb71],
    [37, 20, 0x995797],
    [40, 4, 0xffb8b3],
  );
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 19, 19, x, 11, x + 19, 19, x, 27]).fill(0xf38d99);
    g.moveTo(x - 30, 38)
      .quadraticCurveTo(x, 70, x + 30, 38)
      .fill(0xffdae0)
      .stroke({ color: 0x76375b, width: 3 });
    g.moveTo(x - 24, 38)
      .quadraticCurveTo(x, 56, x + 24, 38)
      .fill(0xfff9e6);
    g.circle(x, 46, 6).fill(0x8b295b);
    g.circle(x, 45, 4).fill(0xfa4264);
    g.circle(x - 1, 43, 1.5).fill(0xffefbe);
  }
};

// A blood supply line with a pulse picked out in hot enamel.
const vault: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x142f3d],
    [3, 29, 0x49abaa],
    [8, 20, 0x67c6b2],
    [32, 4, 0xffc564],
    [39, 18, 0x942447],
    [41, 12, 0xdd364c],
  );
  for (let x = 64; x < 1024; x += 128) {
    g.rect(x - 54, 3, 3, 29).fill(0x377e81);
    g.rect(x - 51, 4, 3, 27).fill(0x95e6c4);
    g.circle(x - 42, 22, 3)
      .circle(x + 42, 22, 3)
      .fill(0x448f93);
    g.moveTo(x - 40, 47)
      .lineTo(x - 17, 47)
      .lineTo(x - 9, 41)
      .lineTo(x, 54)
      .lineTo(x + 8, 43)
      .lineTo(x + 13, 47)
      .lineTo(x + 40, 47)
      .stroke({ color: 0xffb680, width: 3 });
    g.roundRect(x + 46, 34, 13, 25, 3).fill(0xb06339);
    g.rect(x + 48, 36, 8, 15).fill(0xffb533);
    g.rect(x + 48, 38, 8, 4).fill(0xffef9a);
  }
};

const radio: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x382451],
    [4, 32, 0x9857b0],
    [8, 24, 0xc578b8],
    [32, 3, 0xffb575],
    [39, 18, 0x282248],
    [58, 2, 0xed5d79],
  );
  for (let x = 8; x < 1024; x += 16) {
    const crest = 0.5 + Math.cos((x * Math.PI) / 64) * 0.5;
    const h = 5 + Math.round(11 * crest);
    g.rect(x - 5, 56 - h, 10, h).fill(h > 13 ? 0xff655a : 0xf5ac47);
    g.rect(x - 5, 56 - h, 10, 3).fill(0xffe681);
  }
  for (let x = 64; x < 1024; x += 128) {
    g.poly([x - 50, 32, x - 23, 8, x + 15, 8, x - 14, 32]).fill(0xd288b3);
    g.poly([x, 32, x + 29, 8, x + 42, 8, x + 13, 32]).fill(0xdf91b7);
  }
};

// The whole track is a boot, down to the eyelets in the welt.
const hatchery: Painter = (g) => {
  stripes(
    g,
    [0, 62, 0x581e36],
    [3, 29, 0xc7522d],
    [8, 21, 0xed823b],
    [32, 4, 0xffbb52],
    [39, 17, 0x83233d],
    [57, 2, 0xf79436],
  );
  for (let x = 32; x < 1024; x += 64) {
    g.rect(x - 18, 24, 36, 3).fill(0xffaa53);
    for (const dx of [-17, 17]) {
      g.circle(x + dx, 46, 8).fill(0xe58a32);
      g.circle(x + dx, 46, 5).fill(0x732b31);
    }
    g.moveTo(x - 17, 46)
      .lineTo(x + 6, 56)
      .moveTo(x + 17, 46)
      .lineTo(x - 6, 56)
      .stroke({ color: 0xffda86, width: 4 });
  }
};

const uranus: Painter = (g, rng) => {
  stripes(
    g,
    [0, 62, 0x332857],
    [3, 29, 0x5d6bc5],
    [9, 19, 0x7f8ddf],
    [30, 4, 0xaefffb],
    [37, 19, 0x514898],
    [57, 2, 0xac7cd9],
  );
  for (let x = 64; x < 1024; x += 128) {
    const y = 15 + rng() * 9;
    g.poly([x - 60, y, x + 12, y - 3, x + 46, y, x - 30, y + 2]).fill(0x9fbaf8);
    g.ellipse(x, 47, 33, 6).stroke({ color: 0xffaecc, width: 3 });
    g.circle(x - 5, 46, 10)
      .circle(x + 5, 46, 10)
      .fill(0x362650);
    g.circle(x - 6, 44, 8)
      .circle(x + 6, 44, 8)
      .fill(0xb991e8);
    g.moveTo(x, 39)
      .quadraticCurveTo(x - 3, 44, x, 48)
      .stroke({ color: 0x6b417f, width: 2 });
    g.ellipse(x - 7, 40, 3, 1.5).fill(0xf4bbfc);
    g.moveTo(x - 32, 49)
      .quadraticCurveTo(x, 57, x + 32, 49)
      .stroke({ color: 0xffdcaf, width: 3 });
    g.star(x + 49, 44, 4, 6 + rng() * 4, 3).fill(0x93f2f5);
  }
};

/** A low-contrast border behind the hooves, face-on detail at the near edge. */
export const kitLanes: Record<KitWorld, Painter> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
  glue,
  chapel,
  vault,
  radio,
  hatchery,
  uranus,
  ...funeralLanes,
};
