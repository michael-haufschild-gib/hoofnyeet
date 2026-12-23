import type { Graphics } from 'pixi.js';

const INK = 0x3a1230;
const BULBS = [0xff3b3b, 0xffd23b, 0x4be36a, 0x55c8ff, 0xff7bd5] as const;
const POST = { x: 113, top: -128, width: 13 };

/** One candy cane, its crook leaning away from the runway. */
function cane(g: Graphics, x: number, side: number) {
  const { top, width } = POST;
  const crook = 25 * side;
  const shaft = () =>
    g
      .moveTo(x, -2)
      .lineTo(x, top)
      .bezierCurveTo(x, top - 34, x + crook * 2, top - 34, x + crook * 2, top)
      .lineTo(x + crook * 2, top + 13);
  shaft().stroke({ color: INK, width: width + 6, cap: 'round' });
  shaft().stroke({ color: 0xfffaf0, width, cap: 'round' });
  for (let y = -10; y > top; y -= 21)
    g.poly([x - 6, y, x + 6, y - 9, x + 6, y - 18, x - 6, y - 9]).fill(
      0xe3202f,
    );
  g.moveTo(x + crook * 0.24, top - 17)
    .lineTo(x + crook * 0.8, top - 25)
    .moveTo(x + crook * 1.5, top - 22)
    .lineTo(x + crook * 1.98, top - 7)
    .stroke({ color: 0xe3202f, width: width - 2 });
  bow(g, x, top + 20);
}

function bow(g: Graphics, x: number, y: number) {
  for (const side of [-1, 1])
    g.poly([x, y, x + side * 19, y - 12, x + side * 17, y + 11])
      .fill(0x27a34a)
      .stroke({ color: INK, width: 2.6, join: 'round' });
  g.circle(x, y, 5.5).fill(0x3cc862).stroke({ color: INK, width: 2.4 });
}

/** A string of lamps between the canes. Two of the three lamps in each run
 * are lit, and the dark one walks along. */
function garland(g: Graphics, center: number, time: number) {
  const y = POST.top + 36;
  const sag = (u: number) => y + 46 * (1 - (2 * u - 1) ** 2);
  const at = (u: number) => center + POST.x * (2 * u - 1);
  g.moveTo(at(0), sag(0));
  for (let i = 1; i <= 16; i++) g.lineTo(at(i / 16), sag(i / 16));
  g.stroke({ color: 0x1d5a35, width: 3.4 });
  const step = Math.floor(time * 5);
  for (let i = 1; i < 12; i++) {
    const u = i / 12;
    const color = BULBS[i % BULBS.length] ?? 0xffffff;
    const lit = (i + step) % 3 !== 0;
    const [x, top] = [at(u), sag(u) + 8];
    if (lit) g.circle(x, top, 12).fill({ color, alpha: 0.26 });
    g.ellipse(x, top, 5, 7)
      .fill(lit ? color : 0x6a5560)
      .stroke({ color: INK, width: 2 });
  }
}

/** What the takeoff station wears at Christmas instead of its pennants. */
export function drawCandyPosts(g: Graphics, center: number, time: number) {
  for (const side of [-1, 1]) cane(g, center + side * POST.x, side);
  garland(g, center, time);
}

/** Fresh snow on both ends of the frame. */
export function drawSnowCaps(g: Graphics, center: number, y: number) {
  for (const side of [-1, 1]) {
    const x = center + side * 84;
    g.moveTo(x - 19, y + 5)
      .bezierCurveTo(x - 20, y - 11, x - 5, y - 12, x, y - 9)
      .bezierCurveTo(x + 9, y - 14, x + 21, y - 8, x + 19, y + 5)
      .quadraticCurveTo(x + 12, y + 1, x + 7, y + 7)
      .quadraticCurveTo(x, y + 1, x - 6, y + 6)
      .quadraticCurveTo(x - 12, y + 1, x - 19, y + 5)
      .fill(0xffffff)
      .stroke({ color: INK, width: 2.4, join: 'round' });
  }
}
