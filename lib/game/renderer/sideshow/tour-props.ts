import { INK } from '../../crew/ink';
import { OUTLINE, cutout } from './rig';

function jet() {
  return cutout('geyser')
    .moveTo(-13, 3)
    .quadraticCurveTo(-5, -25, -39, -49)
    .quadraticCurveTo(-27, -72, -12, -53)
    .bezierCurveTo(-18, -92, 22, -80, 13, -52)
    .quadraticCurveTo(37, -75, 42, -50)
    .quadraticCurveTo(10, -29, 14, 3)
    .closePath()
    .fill(INK.blue)
    .stroke(OUTLINE)
    .poly([-6, 0, -23, -45, -5, -27, 3, -54, 5, -25, 23, -43, 7, 0])
    .fill(0x13abd4)
    .ellipse(-9, 0, 8, 5)
    .ellipse(6, 0, 11, 5)
    .fill(INK.cream);
}

function crown() {
  return cutout('bath-crown')
    .poly([-22, 0, -26, -19, -12, -11, 0, -25, 11, -10, 26, -18, 22, 0])
    .fill(INK.lemon)
    .stroke(OUTLINE)
    .circle(0, -8, 5)
    .fill(0xd82566);
}

function platter() {
  return cutout('salver')
    .moveTo(-71, 0)
    .quadraticCurveTo(-61, 21, -28, 20)
    .lineTo(-12, 20)
    .lineTo(-22, 31)
    .lineTo(22, 31)
    .lineTo(12, 20)
    .lineTo(28, 20)
    .quadraticCurveTo(61, 21, 71, 0)
    .closePath()
    .fill(0xa087b5)
    .stroke(OUTLINE)
    .ellipse(0, 0, 72, 10)
    .fill(0xffdf97)
    .stroke(OUTLINE)
    .ellipse(0, 0, 62, 6)
    .fill(INK.cream);
}

function bow() {
  return cutout('bow-tie')
    .poly([-21, 0, -27, -16, 0, -5, 27, -16, 23, 0, 28, 15, 0, 6, -26, 15])
    .fill(0x219fac)
    .stroke(OUTLINE)
    .circle(0, 0, 9)
    .fill(INK.blue)
    .stroke(OUTLINE);
}

function wing() {
  return cutout('bat-wing')
    .moveTo(-2, -2)
    .quadraticCurveTo(26, -40, 51, -33)
    .quadraticCurveTo(36, -23, 46, -8)
    .quadraticCurveTo(24, -12, 24, 13)
    .quadraticCurveTo(17, 6, 3, 17)
    .closePath()
    .fill(0x30ca9b)
    .stroke(OUTLINE)
    .moveTo(8, -3)
    .lineTo(33, -20)
    .lineTo(25, 0)
    .stroke({ color: INK.lime, width: 4 });
}

function notes() {
  const aria = cutout('aria');
  const stems = () =>
    aria
      .moveTo(-66, 16)
      .lineTo(-66, -6)
      .lineTo(-51, -11)
      .lineTo(-51, 11)
      .moveTo(71, -7)
      .lineTo(71, -30)
      .lineTo(84, -24);
  stems().stroke({ color: INK.plum, width: 10, miterLimit: 2 });
  return stems()
    .stroke({ color: INK.lemon, width: 4 })
    .ellipse(-71, 16, 9, 7)
    .ellipse(-56, 11, 9, 7)
    .ellipse(65, -7, 10, 7)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 4 });
}

function drop(label: string) {
  return cutout(label)
    .moveTo(0, -19)
    .bezierCurveTo(-6, -9, -17, -1, -13, 10)
    .bezierCurveTo(-7, 24, 14, 19, 14, 5)
    .quadraticCurveTo(14, -3, 0, -19)
    .closePath()
    .fill(INK.blue)
    .stroke(OUTLINE)
    .ellipse(-5, 4, 4, 6)
    .fill(INK.cream);
}

function lava() {
  return cutout('eruption')
    .poly([
      -13, 0, -29, -21, -17, -19, -32, -58, -13, -47, -6, -72, 13, -56, 30, -64,
      17, -27, 34, -26, 14, 0,
    ])
    .fill(0xf34527)
    .stroke(OUTLINE)
    .poly([-8, 0, -16, -32, -5, -23, 3, -49, 9, -18, 18, -22, 10, 0])
    .fill(INK.lemon);
}

function chain() {
  return cutout('cable')
    .rect(-5, 0, 10, 100)
    .fill(INK.plum)
    .rect(-2, 0, 4, 100)
    .fill(INK.lemon);
}

function halo() {
  return cutout('onion-ring')
    .ellipse(0, 0, 36, 10)
    .stroke({ color: INK.plum, width: 13 })
    .ellipse(0, 0, 36, 10)
    .stroke({ color: INK.lemon, width: 6 });
}

function rod() {
  return cutout('clock-rod')
    .roundRect(-6, 0, 12, 75, 6)
    .fill(0xdf8035)
    .stroke(OUTLINE)
    .rect(-3, 5, 5, 59)
    .fill(INK.lemon);
}

/** Local scenery built once at load. Each constructor returns an independent
 * batchable cutout that can turn, scale and travel without new path work. */
export const tourProps = {
  jet,
  crown,
  platter,
  bow,
  wing,
  notes,
  drop,
  lava,
  chain,
  halo,
  rod,
};
