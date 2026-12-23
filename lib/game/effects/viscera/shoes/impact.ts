import { Graphics } from 'pixi.js';
import { INK } from '../../../crew/ink';
import type { ArcadeShot } from '../../../crew/sightlines';

/** The original nine straight speed lines for older recordings. */
export function speedLines() {
  const lines = new Graphics();
  for (let i = -4; i <= 4; i++) {
    const x = i * 11;
    const y = i % 2 === 0 ? -36 : -53;
    const reach = 65 + Math.cos(8.3 * i) * 27;
    lines
      .poly([x - 2, y, x, y - reach, x + 2, y])
      .fill(i % 2 === 0 ? INK.cream : INK.lemon);
  }
  return lines;
}

/** An outlined impact silhouette, drawn once and scaled from the sole. */
export function slamFan() {
  const fan = new Graphics();
  const spikes = [
    -73, -4, -96, -21, -64, -19, -81, -45, -49, -33, -59, -82, -36, -51, -38,
    -97, -17, -57, 4, -84, 25, -42, 46, -90, 43, -39, 76, -68, 56, -29, 88, -42,
    62, -17, 98, -20, 64, -3,
  ];
  fan.poly(spikes).fill(INK.lemon).stroke({ width: 1.7, color: INK.plum });
  fan.poly(spikes.map((n) => n * 0.793)).fill(INK.cream);
  return fan;
}

/** A low dust puff for the archive and shoes with no ink receipt. */
export function dust() {
  const cloud = new Graphics();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const x = Math.cos(a) * 44;
    const y = Math.sin(a) * 12;
    cloud.circle(x, y - 5, i % 2 ? 12 : 19);
  }
  cloud.fill(INK.cream).stroke({ width: 1.8, color: INK.plum });
  return cloud;
}

/** Pose the old dust cloud in screen pixels using elapsed crash seconds. */
export function puff(
  cloud: Graphics,
  { x, y, w, h }: ArcadeShot,
  since: number,
  density: number,
) {
  const spread = Math.min(1, since * 2.7);
  const size = Math.min(w / 172, h / 93, 2.9);
  cloud.visible = density > 0.45 && spread < 1;
  cloud.position.set(x, y);
  cloud.scale.set(size * (1.05 + 0.6 * spread), size * (0.5 + 0.44 * spread));
  cloud.alpha = (1 - spread) * 0.96;
}

/** Tapered highlights travelling with the edges of the falling boot. */
export function soleRush() {
  const lines = new Graphics({ label: 'downstroke' });
  for (let i = -7; i <= 7; i++) {
    const x = i * 8.6;
    const n = 0.5 + 0.5 * Math.sin(2.581 * i);
    const y = Math.abs(i) > 4 ? -7 - n * 14 : -36 - 22 * n;
    const far = y - 62 - n * 84;
    const width = 0.41 + n * 1.31;
    lines
      .poly([x - width, y - 8, x, y, x + width, y - 8, x * 1.09, far])
      .fill(i % 2 ? INK.cream : INK.lemon);
  }
  return lines;
}
