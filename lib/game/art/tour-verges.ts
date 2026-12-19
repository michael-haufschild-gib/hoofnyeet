import type { Graphics } from 'pixi.js';
import type { KitWorld } from '../catalogue/kits';

type Painter = (g: Graphics, rng: () => number) => void;

// Keep the first row in view on crops that reveal only a sliver of the field.
const original = { y: 86, spread: 17 };
const belowSign = { y: 106, spread: 7 };

function scatter(
  first: { y: number; spread: number },
  draw: (g: Graphics, x: number, y: number, rng: () => number) => void,
): Painter {
  return (g, rng) => {
    for (let i = 0; i < 32; i++) {
      const x = (i % 8) * 128 + 42 + rng() * 44;
      const y =
        i < 8
          ? first.y + rng() * first.spread
          : 86 + Math.floor(i / 8) * 75 + rng() * 17;
      draw(g, x, y, rng);
    }
  };
}

/** Locally seeded scraps sit below the lane and away from the tile seams. */
export const kitVerges: Record<KitWorld, Painter> = {
  reef: scatter(original, (g, x, y, rng) => {
    g.star(x, y + 3, 5, 16, 8, rng() * 1.8).fill(0x11777f);
    g.star(x, y, 5, 14, 7, 0.33).fill(0xf88c73);
    g.circle(x - 3, y - 2, 2)
      .circle(x + 3, y - 2, 2)
      .fill(0x994654);
    g.circle(x + 21, y + 5, 4)
      .circle(x + 26, y - 2, 2)
      .fill(0x7eefd4);
  }),
  feast: scatter(original, (g, x, y, rng) => {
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
  jurassic: scatter(original, (g, x, y, rng) => {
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
  opera: scatter(original, (g, x, y, rng) => {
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
  gut: scatter(original, (g, x, y, rng) => {
    const h = 8 + rng() * 17;
    g.ellipse(x, y + 6, 28, 10).fill(0x943058);
    g.roundRect(x - 21, y, 42, 10, 5).fill(0xe56578);
    g.roundRect(x - 10, y + 5 - h, 19, h, 9).fill(0xe56578);
    g.ellipse(x - 3, y + 13 - h, 3, 5).fill(0xffb19b);
    g.circle(x + 18, y - 5, 4).fill(0xacc732);
  }),
  clock: scatter(original, (g, x, y, rng) => {
    g.circle(x, y, 15).fill(0x59497f);
    g.circle(x - 4, y - 3, 11).fill(0xe7ac78);
    g.circle(x + 2, y - 6, 9).fill(0x59497f);
    g.star(x + 20, y - 5, 4, 6 + rng() * 6, 3).fill(0xffdd8b);
  }),
  glue: scatter(belowSign, (g, x, y, rng) => {
    const w = 16 + rng() * 8;
    g.ellipse(x, y + 3, w + 2, 12).fill(0x297d79);
    g.ellipse(x, y, w, 11).fill(0xf19e45);
    g.ellipse(x, y, w - 3, 8).fill(0xffc455);
    g.ellipse(x - 5, y - 6, 4, 6)
      .ellipse(x + 5, y - 6, 4, 6)
      .fill(0xe8fffb)
      .stroke({ color: 0x82443a, width: 1.5 });
    g.ellipse(x + 2, y + 1, 6, 4)
      .circle(x - 5, y, 4)
      .fill(0x4d2844);
    g.circle(x - 6, y - 1, 2).fill(0xf35354);
  }),
  chapel: scatter(belowSign, (g, x, y, rng) => {
    const h = 10 + 6 * rng();
    g.ellipse(x, y + 9, 23, 6).fill(0x4f386c);
    g.poly([
      x - 8,
      y + 9,
      x - 14,
      y - 6,
      x - 8,
      y - h,
      x + 8,
      y - h,
      x + 14,
      y - 6,
      x + 8,
      y + 9,
    ]).fill(0xb678a4);
    g.poly([
      x - 6,
      y + 7,
      x - 11,
      y - 5,
      x - 6,
      y - h + 3,
      x + 6,
      y - h + 3,
      x + 11,
      y - 5,
      x + 6,
      y + 7,
    ]).fill(0x553369);
    g.circle(x - 3, y - 4, 4)
      .circle(x + 3, y - 4, 4)
      .fill(0xf189aa);
    g.poly([x - 6, y - 2, x + 6, y - 2, x, y + 4]).fill(0xf189aa);
    g.ellipse(x + 18, y + 5, 4, 2).fill(0xf7ad91);
  }),
  vault: scatter(belowSign, (g, x, y, rng) => {
    const w = 13 + rng() * 13;
    g.ellipse(x, y + 5, w, 8)
      .circle(x + 22, y + 12, 3)
      .fill(0x91203c);
    g.poly([
      x - 21,
      y + 3,
      x - 11,
      y - 7,
      x + 22,
      y - 7,
      x + 22,
      y + 1,
      x + 11,
      y + 7,
      x - 21,
      y + 7,
    ]).fill(0x9a5438);
    g.poly([x - 20, y + 3, x - 10, y - 8, x + 21, y - 8, x + 11, y + 3]).fill(
      0xe7a342,
    );
    g.rect(x - 11, y - 5, 17, 3).fill(0xffd675);
    g.ellipse(x + 3, y + 3, 6, 3)
      .circle(x + 4, y + 6, 2)
      .fill(0xca354c);
  }),
  radio: scatter(belowSign, (g, x, y, rng) => {
    const w = 18 + 8 * rng();
    g.ellipse(x, y + 4, w + 3, 10).fill(0x423264);
    g.ellipse(x, y, w, 11).fill(0x282244);
    g.poly([
      x - w + 6,
      y - 6,
      x - w + 15,
      y - 9,
      x + 3,
      y,
      x + w - 5,
      y + 5,
      x + w - 16,
      y + 9,
    ]).fill(0x836196);
    g.ellipse(x, y, 8, 5).fill(0xec498c);
    g.ellipse(x, y, 2, 1.5).fill(0x34213e);
    g.ellipse(x + 12, y + 9, 21, 2).fill(0x9760af);
  }),
  hatchery: scatter(belowSign, (g, x, y, rng) => {
    const dx = 8 * rng();
    g.ellipse(x, y + 3, 24, 10).fill(0x713039);
    g.ellipse(x, y, 21, 10)
      .circle(x + 15, y + 3, 7)
      .circle(x - 15, y - 3, 7)
      .fill(0xf6cf91);
    g.ellipse(x + dx, y - 2, 10, 7).fill(0xed752a);
    g.ellipse(x + dx - 3, y - 5, 4, 2).fill(0xffec99);
    g.ellipse(x + dx - 2, y - 9, 15, 3)
      .roundRect(x + dx - 11, y - 16, 16, 7, 3)
      .fill(0xac363c)
      .stroke({ color: 0x52223d, width: 2 });
    g.rect(x + dx - 10, y - 13, 14, 2).fill(0xffcb55);
  }),
  uranus: scatter(belowSign, (g, x, y, rng) => {
    const r = 9 + 5 * rng();
    g.ellipse(x, y, 27, 6).stroke({ color: 0xe19587, width: 3 });
    g.circle(x, y, r + 2).fill(0x462459);
    g.circle(x, y - 1, r).fill(0x9c553e);
    g.circle(x - 5, y - 5, 3)
      .circle(x + 3, y - 1, 2)
      .fill(0xffc354);
    g.moveTo(x - 27, y)
      .quadraticCurveTo(x, y + 14, x + 27, y)
      .stroke({ color: 0xffca68, width: 3 });
    g.star(x + 24, y - 13, 4, 6, 2).fill(0xb0edec);
  }),
};
