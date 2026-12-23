import type { Graphics } from 'pixi.js';
import type { MouthId } from '../../acts/mouths';
import { TRACK } from '../../game-state';

const SURFACE = TRACK.surface;
const BRASS = 0xffc044;
const INK = 0x43132c;

/** Lining, both sides of its folds, and the hole behind them. */
type Flesh = readonly [number, number, number, number];
const FLESH: Record<MouthId, Flesh> = {
  dentures: [0x92273c, 0xdc4550, 0xff7964, 0x3c1029],
  shark: [0x6c1226, 0xb32338, 0xe8465a, 0x2b0716],
  toad: [0x8c3f63, 0xd9628f, 0xff9cba, 0x34122c],
  piano: [0x3a0d18, 0x8d1626, 0xc92a38, 0x14060d],
  toilet: [0x6f7d3a, 0x93a33f, 0xc6cf6a, 0x26311c],
  burger: [0x7c2a1c, 0xb8402e, 0xe8704a, 0x3a0f12],
  gift: [0x0f5a34, 0x1c8a4c, 0x46c878, 0x2c0a1c],
};

interface Hinge {
  x: number;
  y: number;
}

/** Hinged brass braces and the concertina tucked inside the mouth. */
function bellows(
  g: Graphics,
  { x, y }: Hinge,
  gape: number,
  [backing, dark, light]: Flesh,
) {
  const base = SURFACE + 7;
  const roof = y - 13;
  g.poly([-84, base, x - 83, roof, x + 83, roof, 84, base])
    .fill(backing)
    .stroke({ color: INK, width: 5, join: 'round' });
  for (const side of [-1, 1]) {
    const edge = 83 * side;
    for (let i = 0; i < 6; i++) {
      const v = i / 6;
      const row = roof + (base - roof) * v;
      const a = edge + x * (1 - v);
      g.poly([
        a,
        row,
        a + 5 * side,
        row + 4,
        a - 17 * side,
        row + 8,
        a - 18 * side,
        row,
      ]).fill(i % 2 ? dark : light);
    }
    const joint = edge + side * (21 - gape * 0.11);
    const mid = (base + roof) / 2;
    const path = () =>
      g
        .moveTo(edge, base)
        .lineTo(joint, mid)
        .lineTo(edge + x, roof);
    path().stroke({ color: INK, width: 12, join: 'round' });
    path().stroke({ color: BRASS, width: 6, join: 'round' });
    g.circle(joint, mid, 8).fill(BRASS).stroke({ color: INK, width: 3 });
    g.circle(joint - 1, mid - 1, 3).fill(0xfff8ca);
  }
}

/** A dangling uvula swings clear of the tongue as the singer takes a breath. */
export function throat(
  g: Graphics,
  hinge: Hinge,
  gap: number,
  wobble: number,
  mouth: MouthId = 'dentures',
) {
  const { x, y } = hinge;
  const flesh = FLESH[mouth];
  const [, dark, light, hole] = flesh;
  bellows(g, hinge, gap, flesh);
  const base = SURFACE + 8;
  g.moveTo(x - 73, y - 13)
    .quadraticCurveTo(x - 88, base - 7, -59, base)
    .lineTo(59, base)
    .quadraticCurveTo(x + 87, base - 8, x + 73, y - 13)
    .closePath()
    .fill(hole);
  if (gap < 14) return;
  const tip = x + wobble * 11;
  const bottom = y + gap * 0.42;
  g.moveTo(x - 4, y - 19)
    .lineTo(x + 10, y - 19)
    .quadraticCurveTo(x - 1, y + 5, tip + 5, bottom - 1)
    .lineTo(tip - 7, bottom - 2)
    .closePath()
    .fill(dark);
  g.ellipse(tip, bottom, 10, 13).fill(light).stroke({ color: INK, width: 2.5 });
  g.ellipse(tip - 3, bottom - 4, 3, 5).fill({ color: 0xffffff, alpha: 0.6 });
  for (const side of [-1, 1]) {
    const px = x + side * 64;
    g.moveTo(px, y - 5)
      .quadraticCurveTo(px + wobble * 6, y + gap * 0.63, side * 64, base)
      .stroke({ color: 0xc2eefd, width: 2, alpha: 0.89 });
    g.ellipse(px + wobble * 2, y + gap * 0.51, 2, 5).fill(0xffffff);
  }
}
