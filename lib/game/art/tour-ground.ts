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

/** A low-contrast border behind the hooves, face-on detail at the near edge. */
export const kitLanes: Record<KitWorld, Painter> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
};

// Keep the first row in view on crops that reveal only a sliver of the field.
function scatter(
  draw: (g: Graphics, x: number, y: number, rng: () => number) => void,
): Painter {
  return (g, rng) => {
    for (let i = 0; i < 32; i++) {
      const x = (i % 8) * 128 + 42 + rng() * 44;
      const y = 86 + Math.floor(i / 8) * 75 + rng() * 17;
      draw(g, x, y, rng);
    }
  };
}

/** Starfish, sauce, tar, sheet music, villi and stardust under their tracks. */
export const kitVerges: Record<KitWorld, Painter> = {
  reef: scatter((g, x, y, rng) => {
    g.star(x, y + 3, 5, 16, 8, rng() * 1.8).fill(0x11777f);
    g.star(x, y, 5, 14, 7, 0.33).fill(0xf88c73);
    g.circle(x - 3, y - 2, 2)
      .circle(x + 3, y - 2, 2)
      .fill(0x994654);
    g.circle(x + 21, y + 5, 4)
      .circle(x + 26, y - 2, 2)
      .fill(0x7eefd4);
  }),
  feast: scatter((g, x, y, rng) => {
    g.ellipse(x, y + 2, 25, 11).fill(0x6c3238);
    g.ellipse(x, y, 24, 10).fill(0xe29a65);
    g.ellipse(x, y, 19, 6).fill(0xffddac);
    const dx = x + rng() * 13;
    g.ellipse(dx, y, 10, 5)
      .circle(dx + 11, y + 4, 4)
      .circle(dx + 17, y + 8, 2)
      .fill(0xd33f4f);
    g.ellipse(dx - 3, y - 2, 4, 1.5).fill(0xff8c7d);
  }),
  jurassic: scatter((g, x, y, rng) => {
    const w = 14 + rng() * 15;
    g.ellipse(x, y, w + 3, 12).fill(0xaeae50);
    g.ellipse(x, y, w, 9).fill(0x493341);
    g.circle(x + 4, y - 7, 7)
      .circle(x - 10, y - 3, 5)
      .fill(0x513a53);
    g.circle(x + 2, y - 9, 2)
      .circle(x - 11, y - 5, 1.5)
      .fill(0xb2898c);
  }),
  opera: scatter((g, x, y, rng) => {
    const z = y - 4 - rng() * 6;
    g.moveTo(x, y + 5)
      .lineTo(x, y - 11)
      .lineTo(x + 15, z - 10)
      .lineTo(x + 15, z + 6)
      .stroke({ color: 0xb14c61, width: 4 });
    g.ellipse(x - 4, y + 5, 7, 5)
      .ellipse(x + 11, z + 6, 7, 5)
      .fill(0xe6805c);
    g.star(x + 23, y + 10, 4, 6, 2).fill(0xffbf69);
  }),
  gut: scatter((g, x, y, rng) => {
    const h = 8 + rng() * 17;
    g.ellipse(x, y + 6, 28, 10).fill(0x943058);
    g.roundRect(x - 21, y, 42, 10, 5).fill(0xe56578);
    g.roundRect(x - 10, y + 5 - h, 19, h, 9).fill(0xe56578);
    g.ellipse(x - 3, y + 13 - h, 3, 5).fill(0xffb19b);
    g.circle(x + 18, y - 5, 4).fill(0xacc732);
  }),
  clock: scatter((g, x, y, rng) => {
    g.circle(x, y, 15).fill(0x59497f);
    g.circle(x - 4, y - 3, 11).fill(0xe7ac78);
    g.circle(x + 2, y - 6, 9).fill(0x59497f);
    g.star(x + 20, y - 5, 4, 6 + rng() * 6, 3).fill(0xffdd8b);
  }),
};
