import type { anatomyAntic, AnatomyAntic } from '../motion/anatomy-motion';
import { ease } from '../motion/easing';
import { CREAM, INK, type CarnageBrush } from './carnage-brush';

/** One resolved gag pose, as the motion module hands it over. */
export type Antic = NonNullable<ReturnType<typeof anatomyAntic>>;

/** Paints one gag around the organ already drawn at `x`,`y`. */
type AnticPainter = (
  brush: CarnageBrush,
  p: Antic,
  x: number,
  y: number,
  size: number,
) => void;

/**
 * Paddles on their leads, then a discharge arc across the organ. Runs from
 * 0.55 s to 2.5 s after the contact; the arc needs `shock` above 0.08.
 */
function defibrillator(
  brush: CarnageBrush,
  p: Antic,
  x: number,
  y: number,
  size: number,
) {
  const t = p.age;
  if (t <= 0.55 || t >= 2.5) return;
  const g = brush.drawings;
  const ready = ease((t - 0.55) / 0.5),
    retreat = ease((t - 1.8) / 0.7);
  const reach = size * (0.68 - ready * 0.32 + retreat * 0.42);
  for (const side of [-1, 1]) {
    const px = x + side * reach,
      py = y + size * 0.13;
    brush.ribbon(
      p.root.x + side * 8,
      p.root.y,
      px,
      py,
      brush.time,
      3,
      brush.pink,
      15,
    );
    brush.art('bone', px, py - 8, 30, 11, side * (-0.9 + ready * 0.8));
    g.roundRect(px - 5, py - 12, 10, 19, 3)
      .fill(0xa6dcd0)
      .stroke({ color: INK, width: 2 });
  }
  if (p.shock <= 0.08) return;
  g.moveTo(x - reach, y);
  for (let i = 1; i <= 9; i++)
    g.lineTo(
      x - reach + (i / 9) * reach * 2,
      y + (i % 2 ? -1 : 1) * (8 + p.shock * 8),
    );
  g.stroke({ color: 0xc2fff1, width: 4 });
  g.star(x, y, 9, size * (0.58 + p.shock * 0.12), size * 0.45, t).stroke({
    color: 0xffeb9a,
    width: 2,
    alpha: p.shock,
  });
}

/**
 * Inflation ribs from 0.8 s to 2.1 s, then a burst that throws hearts and eyes
 * outward between 2.0 s and 2.8 s. The two overlap by design.
 */
function balloon(
  brush: CarnageBrush,
  p: Antic,
  x: number,
  y: number,
  size: number,
) {
  const t = p.age;
  const g = brush.drawings;
  if (t > 0.8 && t < 2.1)
    for (let i = 0; i < 3; i++) {
      const yy = y + size * (0.05 + i * 0.15);
      g.moveTo(x + size * 0.48, yy)
        .quadraticCurveTo(x + size * 0.75, yy - 8, x + size * 0.8, yy + 2)
        .stroke({ color: CREAM, width: 2.2, alpha: p.balloon });
    }
  if (t <= 2 || t >= 2.8) return;
  const a = (t - 2) / 0.8;
  for (let i = 0; i < 7; i++) {
    const angle = (i * Math.PI * 2) / 7;
    brush.art(
      i % 2 ? 'eye' : 'heart',
      x + Math.cos(angle) * (16 + a * 62),
      y + Math.sin(angle) * (16 + a * 47) + a * a * 22,
      16,
      19,
      angle + a * 4,
      1 - a,
    );
  }
}

/** Both rotor blades thrown clear once the hub gives way at 2 s. */
function rotorDebris(
  brush: CarnageBrush,
  x: number,
  hubY: number,
  snap: number,
) {
  for (const side of [-1, 1])
    brush.art(
      'bone',
      x + side * snap * 78,
      hubY - snap * 50 + snap * snap * 85,
      47,
      15,
      side * snap * 10,
      Math.max(0, 1 - snap),
    );
}

/** A mast and spinning rotor from 0.22 s, shedding its blades after 2 s. */
function helicopter(
  brush: CarnageBrush,
  p: Antic,
  x: number,
  y: number,
  size: number,
) {
  const t = p.age;
  if (t <= 0.22 || t >= 3.0) return;
  const g = brush.drawings;
  const snap = Math.max(0, t - 2),
    hubY = y - size * 0.51;
  g.moveTo(x, y - size * 0.31)
    .lineTo(x, hubY)
    .stroke({ color: brush.pink, width: 4 });
  if (snap) {
    rotorDebris(brush, x, hubY, snap);
    return;
  }
  for (let i = 0; i < 2; i++)
    brush.art('bone', x, hubY, 76, 18, t * 28 + (i * Math.PI) / 2);
  g.ellipse(x, hubY, 41, 7).stroke({ color: CREAM, width: 2, alpha: 0.6 });
}

/** A canopy on two shroud lines from 0.2 s, collapsing from 2.15 s. */
function parachute(
  brush: CarnageBrush,
  p: Antic,
  x: number,
  y: number,
  size: number,
) {
  const t = p.age;
  if (t <= 0.2 || t >= 3.4) return;
  const close = ease((t - 2.15) / 0.3);
  const canopyY = y - size * (0.8 - close * 0.48);
  const canopy = brush.art(
    'helmet',
    x,
    canopyY,
    size * (1.5 - close * 0.25),
    size * 0.92,
    -0.1 + Math.sin(t * 7) * 0.12,
  );
  if (canopy) canopy.scale.y *= 1 - close * 0.5;
  for (const side of [-1, 1])
    brush.ribbon(
      x + side * size * 0.49,
      canopyY + size * 0.09,
      x + side * size * 0.2,
      y - size * 0.1,
      brush.time,
      2,
      CREAM,
      0,
    );
}

/** Prop movements in world pixels around each organ. Each borrows the live brush for a frame. */
export const ANTICS: Record<AnatomyAntic, AnticPainter> = {
  defibrillator,
  balloon,
  helicopter,
  parachute,
};
