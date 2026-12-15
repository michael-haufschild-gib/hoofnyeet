import type { Graphics } from 'pixi.js';
/** A straw stalk with its split tip, drawn in the caller's rotated frame. */
export function drawStraw(g: Graphics, alpha: number) {
  g.moveTo(-8, 0).lineTo(8, 0).stroke({ color: 0x96632f, width: 3, alpha });
  g.moveTo(-8, -0.7)
    .lineTo(7, -0.7)
    .stroke({ color: 0xfbe499, width: 1.4, alpha });
  g.moveTo(-3, -3)
    .lineTo(-1, 0)
    .lineTo(-3, 3)
    .stroke({ color: 0xe7bf63, width: 1.5, alpha });
}

/** A torn memo with two lines of ruined text, in the caller's rotated frame.
 * Candy mode inks the text violet so the page never reads as blood-spotted. */
export function drawPaper(g: Graphics, alpha: number, gentle: boolean) {
  g.poly([-8, -5, 5, -5, 9, 0, 7, 6, -8, 4])
    .fill({ color: 0xffedbf, alpha })
    .stroke({ color: 0x846870, width: 0.8, alpha });
  g.moveTo(-5, -2)
    .lineTo(3, -2)
    .moveTo(-5, 1)
    .lineTo(5, 1)
    .stroke({
      color: gentle ? 0xb77ae4 : 0xb82148,
      width: 1,
      alpha,
    });
}

/** Syrup spatter uses the same droplet trajectory as the full palette. */
export function drawSyrup(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  elongation: number,
  angle: number,
  alpha: number,
) {
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  g.save().setTransform(cs, sn, -sn, cs, x, y);
  g.moveTo(0, -r * 2.5 * elongation)
    .bezierCurveTo(r * 0.25, -r * 0.6, r, -r * 0.3, r, 0)
    .bezierCurveTo(r, r * 1.2, -r, r * 1.2, -r, 0)
    .bezierCurveTo(-r, -r * 0.3, -r * 0.25, -r * 0.6, 0, -r * 2.5 * elongation)
    .fill({ color: 0xa579e6, alpha })
    .stroke({ color: 0x5c387b, alpha, width: 0.8 });
  g.ellipse(-r * 0.25, -r * 0.1, r * 0.2, r * 0.35).fill({
    color: 0xf1d5ff,
    alpha,
  });
  g.restore();
}
