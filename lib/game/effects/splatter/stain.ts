import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Pour } from './pour';

/** Radius of the middle of a stain on the glass, in its own units. */
export const STAIN = 46;
const ARMS = 7;
const DRIPS = 5;

/** Something soft hits the glass, sticks and starts to run. No two stains
 * have the same arms, and every drip waits for its own weight. In the end
 * the arms are hauled in and every drip lets go as a drop of its own. */
export function glassSplat(pour: Pour, t: number, seed: number) {
  const n = (i: number) => noise(seed, 300 + i);
  const flat = 1 - Math.exp(-26 * t) * Math.cos(24 * t);
  const pull = 1 - smoothStep(0.48, 1.02, t);
  const dry = 1 - smoothStep(0.74, 1.24, t);
  const wide = 0.85 + 0.35 * n(1);
  const body = STAIN * flat * dry;
  const sag = 46 * (1 - dry);
  pour.link(
    { x: -17 * wide * flat * dry, y: 3 + sag, r: body * (0.72 + 0.2 * n(2)) },
    { x: 19 * wide * flat * dry, y: 6 * n(3) + sag, r: body * 0.82 },
  );
  if (pull > 0.1) arms(pour, { flat, pull, wide, n });
  for (let i = 0; i < DRIPS; i++) drip(pour, t, i, flat, n);
}

type Roll = (i: number) => number;

function arms(
  pour: Pour,
  hit: { flat: number; pull: number; wide: number; n: Roll },
) {
  const { flat, pull, wide, n } = hit;
  const turn = n(5) * 6.28;
  for (let i = 0; i < ARMS; i++) {
    const a = turn + ((i + 0.8 * n(10 + i)) * 6.28) / ARMS;
    const c = Math.cos(a) * wide;
    const s = Math.sin(a) * 0.9;
    const long = (58 + 62 * n(20 + i) ** 2) * flat * pull;
    const neck = (3.4 + 3 * n(30 + i)) * flat;
    const knee = { x: c * long * 0.72, y: s * long * 0.72, r: neck };
    // A broad foot, a thin neck and most of the weight in the tip.
    pour.link(
      { x: c * 24 * pull, y: s * 24 * pull, r: 21 * pull * flat },
      knee,
    );
    pour.link(knee, {
      x: c * long,
      y: s * long,
      r: neck * (1.3 + 0.9 * n(40 + i)),
    });
    if (i % 3) continue;
    const far = (58 + 62 * n(20 + i) ** 2) * flat + 16 + 26 * n(45 + i);
    const dot = { x: c * far, y: s * far, r: neck * 1.1 * pull };
    pour.link(dot, { x: dot.x - c * 6, y: dot.y - s * 6, r: dot.r * 0.4 });
  }
}

function drip(pour: Pour, t: number, i: number, flat: number, n: Roll) {
  const run = smoothStep(0.03 + 0.3 * n(50 + i), 1.25, t);
  const loose = smoothStep(0.66 + 0.2 * n(65 + i), 1.16, t);
  const slide = 760 * (0.6 + n(75 + i)) * Math.max(0, t - 0.86) ** 2;
  const left = flat * (1 - smoothStep(1.1, 1.34, t));
  const x = (i - (DRIPS - 1) / 2) * 19 + 14 * (n(60 + i) - 0.5);
  const top = 14 + 16 * n(70 + i);
  const fall = 150 * (0.4 + n(80 + i)) * run;
  const bulb = (5.5 + 4.5 * n(90 + i)) * (0.55 + 0.45 * Math.min(1, run * 4));
  pour.link(
    {
      x,
      y: top + slide + fall * loose * (1 - 0.18 * left),
      r: (9 - 5 * run) * left,
      flow: -fall,
    },
    {
      x: x + 5 * Math.sin(i + 2 * run),
      y: top + fall + slide,
      r: bulb * (1 + 0.25 * loose) * left,
    },
  );
}
