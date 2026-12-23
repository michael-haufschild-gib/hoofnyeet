import type { Graphics } from 'pixi.js';

type Painter = (g: Graphics, rng: () => number) => void;

/** Carry the bevel through each tile join. Keep individual gags away
 * from both edges so they repeat even at the widest camera setting. */
function surface(
  ink: number,
  top: number,
  light: number,
  lip: number,
  paint: Painter,
): Painter {
  return (g, rng) => {
    g.rect(0, 0, 1024, 62).fill(ink);
    g.rect(0, 4, 1024, 32).fill(top);
    g.rect(0, 4, 1024, 5).fill(light);
    // Catch light on the trim under the recessed edge of the runway.
    g.rect(0, 32, 1024, 4).fill({ color: ink, alpha: 0.34 });
    g.rect(0, 39, 1024, 17).fill(lip);
    g.rect(0, 39, 1024, 2).fill({ color: light, alpha: 0.44 });
    paint(g, rng);
  };
}

const morgue = surface(0x27465a, 0x7ed7ea, 0xf2fffc, 0x4982a6, (g, rng) => {
  for (let x = 32; x < 1024; x += 64) {
    const d = rng() * 9;
    g.poly([x - 25, 28, x + 2, 11, x + 19, 11, x - 8, 28]).fill(0xb7edf9);
    g.poly([
      x - 31,
      35,
      x + 30,
      35,
      x + 17,
      45,
      x + 12,
      39,
      x + 5,
      53 + d,
      x - 8,
      40,
      x - 13,
      47,
      x - 23,
      40,
    ]).fill(0xf0fcff);
    g.poly([x - 6, 39, x + 9, 38, x + 4, 47 + d]).fill(0x99deea);
  }
});

const flume = surface(0x183859, 0x0eb9d2, 0xffec93, 0xdf5041, (g, rng) => {
  for (let x = 8; x < 1024; x += 16) {
    const rise = 11 + 4 * Math.cos(x / 10);
    g.rect(x - 7, 9, 14, 25).fill(x % 32 === 8 ? 0x2cdce4 : 0x44ead8);
    g.circle(x, rise + 9 * rng(), 3).fill(0xd8fff2);
  }
  for (let x = 32; x < 1024; x += 64)
    g.poly([x - 26, 55, x - 9, 39, x + 13, 39, x - 4, 55]).fill(0xfff4ca);
});

const aviary = surface(0x512b57, 0xedb35e, 0xfff1af, 0x93285a, (g, rng) => {
  for (let x = 16; x < 1024; x += 32) {
    const height = 8 + 5 * rng();
    g.moveTo(x - 14, 11)
      .quadraticCurveTo(x - 18, 28, x, 33)
      .quadraticCurveTo(x + 18, 28, x + 14, 11)
      .fill(0xffdf8b);
    g.ellipse(x, 22, 4, 7).fill(0xb87539);
    g.ellipse(x, 52, 11, height)
      .fill(x % 64 < 32 ? 0xc74868 : 0x6d397c)
      .stroke({ color: 0x533254, width: 2 });
    g.moveTo(x, 45).lineTo(x, 53).stroke({ color: 0xf98385, width: 2 });
  }
});

const crypt = surface(0x58374a, 0xbc7763, 0xffdd9d, 0x32243e, (g, rng) => {
  for (let x = 32; x < 1024; x += 64) {
    g.roundRect(x - 30, 9, 60, 23, 4).fill(0xeaa67e);
    g.roundRect(x - 28, 10, 56, 6, 3).fill(0xffcd9b);
    g.poly([x - 21, 32, x - 8, 20, x - 15, 31, x + 4, 29]).fill(0xac665a);
    const y = 47 + rng() * 2;
    g.ellipse(x - 8, y, 6, 3)
      .ellipse(x + 8, y, 6, 3)
      .fill(0xffd969);
    g.circle(x - 6, y, 2)
      .circle(x + 10, y, 2)
      .fill(0x451f3e);
  }
});

const noon = surface(0x423044, 0xb5674e, 0xffecd5, 0x743b3e, (g, rng) => {
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 61, 9, 123, 24, 3).fill(0xe59c60);
    g.ellipse(x + 12, 23, 19, 4).fill(0xb76b4b);
    g.ellipse(x + 16, 21, 8, 1.5).fill(0x964931);
    g.circle(x - 51, 20, 5)
      .circle(x + 51, 20, 5)
      .fill(0x5a3542);
    g.circle(x - 52, 18, 2)
      .circle(x + 50, 18, 2)
      .fill(0xdbc3a1);
    const drift = 7 * rng();
    g.poly([x - 53, 38, x - 15, 38, x - 29, 45 + drift, x - 41, 45]).fill(
      0xc8eeff,
    );
  }
});

const nebula = surface(0x512550, 0xff9b2b, 0xfff8ca, 0x913f4d, (g, rng) => {
  for (let x = 16; x < 1024; x += 32) {
    const r = 6 + 7 * rng();
    g.ellipse(x, 21, r, r * 0.67).fill(0xe36923);
    g.ellipse(x, 24, r - 1, r * 0.49).fill(0xffbc38);
    g.star(x, 48, 4, 8, 3, 0.53).fill(x % 64 < 32 ? 0xffba48 : 0xffed95);
  }
});

/** Trackside entrance and on-hit motions for the six final opponents. */
export const funeralLanes = { morgue, flume, aviary, crypt, noon, nebula };
