import type { Graphics } from 'pixi.js';
import { kitLanes } from './tour-ground';
import type { WorldId } from '../content';

/** World units of track behind the contact line. Spectators stand at the back edge. */
export const SHOULDER = 11;

type Painter = (g: Graphics, rng: () => number) => void;

function band(g: Graphics, y: number, h: number, color: number) {
  g.rect(0, y, 1024, h).fill(color);
}

/** Fine streaks slanted into the path help the eye follow a fast pan. */
function streaks(g: Graphics, rng: () => number, dark: number, light: number) {
  for (let i = 0; i < 48; i++) {
    const x = 42 + rng() * 916;
    const y = 7 + rng() * 26;
    const width = 8 + rng() * 58;
    g.poly([
      x,
      y,
      x + width * 0.8,
      y - 1,
      x + width,
      y,
      x + width * 0.22,
      y + 2,
    ]).fill({ color: i % 2 ? dark : light, alpha: 0.22 });
  }
}

function turf(g: Graphics, x: number, y: number, shade: number, bud: number) {
  const h = 9 + shade * 7;
  g.poly([
    x - 15,
    y + 3,
    x - 22,
    y - h * 0.7,
    x - 9,
    y - h * 0.32,
    x - 5,
    y - h,
    x + 3,
    y - 1,
    x + 14,
    y - h * 0.8,
    x + 12,
    y - 3,
    x + 22,
    y - 8,
    x + 13,
    y + 3,
  ]).fill(0x558638);
  g.poly([
    x - 12,
    y + 3,
    x - 16,
    y - h * 0.4,
    x - 5,
    y,
    x - 5,
    y - h * 0.68,
    x + 5,
    y + 1,
    x + 12,
    y - h * 0.48,
    x + 10,
    y + 3,
  ]).fill(0xbada48);
  if (bud < 0.35) return;
  const a = x + 12,
    b = y - h * 0.8;
  for (let k = 0; k < 5; k++) {
    g.circle(a + Math.cos(k * 1.257) * 4, b + Math.sin(k * 1.257) * 4, 3);
  }
  g.fill(bud > 0.88 ? 0xffc3d5 : 0xfff9da);
  g.circle(a, b, 3).fill(0xff9c25);
}

const farm: Painter = (g, rng) => {
  band(g, 0, 46, 0xf5ab48);
  band(g, 0, 5, 0xc57836);
  band(g, 4, 34, 0xffcb67);
  band(g, 7, 2, 0xffdd88);
  streaks(g, rng, 0xce6a2b, 0xfff7bc);
  for (let i = 0; i < 44; i++) {
    const x = 10 + rng() * 1004,
      y = 17 + rng() * 25;
    const r = 1 + rng() * 4;
    g.ellipse(x, y, r, r * 0.48).fill(0xeb9134);
    g.ellipse(x - 1, y - 1, r * 0.77, r * 0.34).fill(0xffec9b);
  }
  band(g, 42, 19, 0x84c83d);
  band(g, 43, 5, 0xb5e342);
  band(g, 57, 3, 0x619637);
  for (let i = 0; i < 30; i++) {
    const x = 25 + rng() * 970;
    g.poly([
      x - 24,
      42,
      x - 8,
      40,
      x + 24,
      39,
      x + 18,
      42,
      x,
      46,
      x - 7,
      45,
    ]).fill(i % 3 ? 0xf5ab48 : 0x9bd136);
  }
  for (let x = 34; x < 992; x += 82 + rng() * 70)
    turf(g, x, 52 + rng() * 11, rng(), rng());
};

const candy: Painter = (g, rng) => {
  band(g, 0, 62, 0xa73b68);
  band(g, 0, 5, 0xcd6487);
  band(g, 5, 39, 0xff93a6);
  band(g, 44, 14, 0xcc8051);
  band(g, 54, 4, 0xffbe69);
  streaks(g, rng, 0x943263, 0xfffbc9);
  for (let i = 0; i < 16; i++) {
    const x = 32 + i * 64;
    const length = 10 + rng() * 12;
    g.roundRect(x - 17, 35, 16, length + 2, 8).fill(0x942f54);
    g.roundRect(x - 18, 34, 15, length, 7).fill(0xffe9c8);
    g.circle(x + 12, 41, 8).fill(0xffe9c8);
    g.moveTo(x - 8, 44)
      .lineTo(x - 4, 42)
      .stroke({ color: 0xf45284, width: 3, cap: 'round' });
  }
  band(g, 35, 9, 0xffe9c8);
  band(g, 35, 3, 0xfff8ed);
  for (let i = 0; i < 60; i++) {
    const x = 8 + rng() * 1002,
      y = 11 + rng() * 28;
    const c = [0x6eeedc, 0xffdf71, 0xfff6d4, 0xcf2e6e][i % 4];
    g.moveTo(x, y)
      .lineTo(x + 6, y + (rng() - 0.5) * 8)
      .stroke({ color: c, width: 2.7, cap: 'round' });
  }
};

const carnival: Painter = (g) => {
  band(g, 0, 62, 0x522041);
  band(g, 3, 42, 0xc93763);
  band(g, 5, 31, 0xf04869);
  band(g, 7, 2, 0xff7e76);
  band(g, 37, 6, 0xffbb45);
  band(g, 37, 2, 0xffeb82);
  band(g, 58, 2, 0xec8c36);
  for (let x = 16; x < 1024; x += 32) {
    g.poly([x - 8, 24, x, 19, x + 8, 24, x, 29]).fill(0xe23a58);
    g.circle(x, 51, 5.4).fill(0xb9513d);
    g.circle(x, 50, 3.9).fill(0xffd36a);
    g.circle(x - 1, 49, 2.6).fill(0xfff4c0);
  }
};

function joinTiles(g: Graphics, width: number, shade: number, rim: number) {
  for (let x = width / 2; x < 1024; x += width) {
    g.moveTo(x - 6, 1)
      .lineTo(x + 6, 43)
      .stroke({ color: shade, width: 1.5 });
    g.moveTo(x - 4, 1)
      .lineTo(x + 8, 43)
      .stroke({ color: rim, width: 1.5 });
    g.rect(x + 5, 46, 3, 12).fill(shade);
  }
}

const office: Painter = (g) => {
  band(g, 0, 62, 0x1e394c);
  band(g, 2, 41, 0x7caba5);
  band(g, 7, 33, 0x95c7b5);
  band(g, 48, 9, 0x4f747d);
  band(g, 48, 2, 0x9acdc1);
  for (let x = 0; x < 1024; x += 256) {
    g.poly([x + 30, 9, x + 113, 9, x + 82, 37, x + 4, 37]).fill(0xadd8bf);
    g.poly([x + 127, 9, x + 147, 9, x + 116, 37, x + 98, 37]).fill(0xadd8bf);
    g.circle(x + 107, 53, 2).fill(0x25445d);
  }
  joinTiles(g, 128, 0x547780, 0xc1e2c9);
};

const moon: Painter = (g, rng) => {
  band(g, 0, 58, 0xd6893d);
  band(g, 4, 38, 0xffcb3f);
  band(g, 42, 6, 0xffe580);
  band(g, 51, 7, 0xb36035);
  band(g, 4, 2, 0xfff496);
  streaks(g, rng, 0xec7209, 0xfff7a2);
  for (let i = 0; i < 30; i++) {
    const x = 20 + rng() * 984,
      y = 5 + rng() * 48,
      r = 2 + rng() * 12;
    g.ellipse(x, y + 1.4, r + 1, r * 0.41).fill(0xffeb7a);
    g.ellipse(x, y, r, r * 0.39).fill(0xce5d1f);
    g.ellipse(x + 0.5, y + 1, r * 0.87, r * 0.3).fill(0xf79523);
  }
};

const afterlife: Painter = (g) => {
  band(g, 0, 62, 0x347691);
  band(g, 3, 40, 0x72cfd4);
  band(g, 7, 33, 0xb4ece1);
  band(g, 14, 23, 0x91dfd8);
  band(g, 48, 10, 0x5ca0c0);
  band(g, 48, 2, 0xbfecf7);
  joinTiles(g, 64, 0x4ba3ae, 0xeafdca);
  for (let x = 16; x < 1024; x += 128) {
    g.star(x, 21, 4, 9, 2).fill(0xe7fff3);
    g.star(x + 11, 15, 4, 4, 1).fill(0xffffff);
    g.poly([x + 37, 22, x + 49, 16, x + 61, 22, x + 49, 28]).fill(0x69cfcf);
  }
};

const lanes: Record<WorldId, Painter> = {
  farm,
  candy,
  carnival,
  office,
  moon,
  afterlife,
  ...kitLanes,
};

/** Illustrate the road once, inside the 1024-unit repeat of the ground. */
export function runningLane(g: Graphics, id: WorldId, rng: () => number) {
  lanes[id](g, rng);
}
