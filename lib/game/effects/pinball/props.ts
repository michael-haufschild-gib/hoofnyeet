import { Graphics, Sprite, type Container, type Texture } from 'pixi.js';
import { INK } from '../../crew/ink';

/** One costume for the fairground and one for the dentist. */
export interface Props {
  open: Container;
  shut: Container;
  flipper: Container;
  balls: Container[];
}

function cutout(texture: Texture, width: number, height = width) {
  const sprite = new Sprite({ texture, anchor: 0.5 });
  sprite.setSize(width, height);
  return sprite;
}

/** The loader may still be preparing a replay. Never borrow from another act. */
export function dentist(art: Record<string, Texture>): Props | undefined {
  const { gob, chomp, tongue, peeper, molar, ticker } = art;
  if (!gob || !chomp || !tongue || !peeper || !molar || !ticker) return;
  return {
    open: cutout(gob, 133),
    shut: cutout(chomp, 136),
    flipper: cutout(tongue, 222, 98),
    balls: [cutout(molar, 67), cutout(peeper, 68), cutout(ticker, 65)],
  };
}

const dark = INK.plum;
const stripe = { color: dark, width: 4, cap: 'round' } as const;

function ball(color: number) {
  return new Graphics()
    .circle(0, 0, 29)
    .fill(color)
    .stroke({ color: dark, width: 5 })
    .arc(0, 0, 22, 3.54, 4.21)
    .stroke({ width: 4, color: INK.cream, cap: 'round' })
    .circle(-4, -22, 2.7)
    .fill(INK.cream);
}

function tennis() {
  const art = ball(0xc7ff47);
  for (const side of [-1, 1]) {
    art
      .moveTo(22 * side, -15)
      .bezierCurveTo(6 * side, -12, 6 * side, 13, 22 * side, 16)
      .stroke({ color: INK.cream, width: 5 });
  }
  return art;
}

function eight() {
  const art = ball(0x352353).circle(2, 1, 17).fill(INK.cream);
  for (const y of [-5, 6]) art.circle(2, y, 5).stroke(stripe);
  return art;
}

function basketball() {
  const art = ball(0xff942f);
  for (const side of [-1, 1]) {
    art
      .moveTo(-21, 18 * side)
      .quadraticCurveTo(0, 4 * side, 21, 18 * side)
      .stroke(stripe);
  }
  art.moveTo(-26, 0).lineTo(26, 0).moveTo(0, -27).lineTo(0, 27).stroke(stripe);
  return art;
}

function hoop(goal: boolean) {
  const art = new Graphics()
    .roundRect(-59, -47, 118, 72, 16)
    .fill(INK.cream)
    .stroke({ color: dark, width: 8 })
    .roundRect(-51, -39, 102, 54, 11)
    .fill(0x2ac9cc)
    .roundRect(-27, -27, 54, 31, 6)
    .stroke({ color: INK.cream, width: 5 });
  for (const side of [-1, 1]) {
    for (let x = -25; x <= 25; x += 17) {
      art
        .moveTo(x + side * 16, 2)
        .lineTo(x * 0.66 - side * 12, 45)
        .stroke({ color: INK.cream, width: 5, cap: 'round' });
    }
  }
  art
    .ellipse(0, 0, 47, 16)
    .fill(dark)
    .stroke({ color: dark, width: 14 })
    .ellipse(0, 0, 47, 16)
    .stroke({ color: 0xff7528, width: 8 });
  if (goal)
    art
      .star(0, 1, 5, 51, 26)
      .fill(INK.lemon)
      .stroke({ color: dark, width: 7, join: 'round' });
  return art;
}

function bat() {
  return new Graphics()
    .roundRect(-107, -17, 84, 33, 10)
    .fill(INK.lemon)
    .stroke({ color: dark, width: 7 })
    .roundRect(-71, -26, 172, 50, 22)
    .fill(0x139d8d)
    .stroke({ color: dark, width: 7 })
    .roundRect(-65, -20, 159, 35, 14)
    .fill(0x3ee2ba)
    .roundRect(-55, -17, 123, 6, 3)
    .fill(INK.cream);
}

/** A regulation hoop, one outsized bat and three completely wrong sports. */
export function sports(): Props {
  return {
    open: hoop(false),
    shut: hoop(true),
    flipper: bat(),
    balls: [tennis(), eight(), basketball()],
  };
}

/** Draw the sticky rim once. It drops with its own reflection on the glass. */
export function stain(gentle: boolean) {
  if (gentle)
    return new Graphics().star(0, 0, 10, 50, 24).fill(INK.lemon).stroke(stripe);
  const ink = new Graphics();
  const syrup = 0xee184f;
  for (let i = 0; i < 9; i++) {
    const x = Math.cos(i * 2.4),
      y = Math.sin(i * 2.4);
    const r = i % 2 ? 22 : 36;
    ink.circle(r * x, r * y, 9 + (i % 5)).fill(syrup);
    ink.circle(48 * x, 41 * y, 2 + (i % 4)).fill(syrup);
  }
  for (const x of [-14, 9]) {
    const length = x === 9 ? 47 : 40;
    ink
      .roundRect(x - 3, 14, 6, length - 14, 3)
      .fill(syrup)
      .circle(x, length, 5)
      .fill(syrup)
      .circle(x - 1, length - 1, 1.8)
      .fill(INK.cream);
  }
  return ink;
}
