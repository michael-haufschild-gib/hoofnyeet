import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { squirt, toss } from './jet';
import type { Pour } from './pour';
import type { Impact, Shape, Side } from './bed';
import { SHAPES } from './shapes';

/** One hit on a body or a prop, thrown back along the surface normal. */
export function backsplash(
  pour: Pour,
  hit: { t: number; seed: number; power: number; y: number },
  nx: number,
  ny: number,
) {
  // Nothing splashes down through the road.
  const facing = hit.y > -40 && ny > 0 ? -ny : ny;
  const middle = Math.atan2(-facing, -nx);
  const from = { x: 0, y: Math.min(-7, hit.y) };
  fan(
    { pour, dir: -1, seed: hit.seed },
    { t: hit.t, seed: hit.seed, power: hit.power, feet: [from, from] },
    { from: middle - 1.2, to: middle + 1.2, speed: 760, girth: 19, jets: 7 },
  );
}

/** Jets from one spot. `from` and `to` are radians, clockwise from the left. */
interface Fan {
  from: number;
  to: number;
  speed: number;
  girth: number;
  jets: number;
}

/** One connected body on the first sheet, loose drops on the second. */
function fan(side: Side, hit: Impact, spread: Fan) {
  const [at] = hit.feet;
  if (side.dir > 0) return shower(side, hit, spread);
  const { from, to, speed, girth, jets } = spread;
  for (let i = 0; i < jets; i++) {
    const n = noise(side.seed, 140 + i);
    const a = from + ((to - from) * (i + 0.8 * n - 0.4)) / (jets - 1);
    const v = speed * hit.power * (i % 2 ? 0.64 : 1) * (0.84 + 0.32 * n);
    squirt(
      side.pour,
      {
        ...at,
        vx: -v * Math.cos(a),
        vy: -v * Math.sin(a),
        girth: girth * (0.8 + 0.4 * noise(side.seed, 160 + i)),
        head: 0.44 + 0.34 * n,
        start: 0.012 * noise(side.seed, 180 + i),
        open: 0.13 + 0.05 * n,
        nodes: 4,
        seed: side.seed + i * 41,
      },
      hit.t,
    );
  }
}

function shower({ pour, seed }: Side, hit: Impact, { from, to, speed }: Fan) {
  const [at] = hit.feet;
  for (let i = 0; i < 15; i++) {
    const n = noise(seed, 200 + i);
    const a = from + (to - from) * noise(seed, 230 + i);
    const v = speed * hit.power * (0.5 + 0.85 * n);
    const drop = { ...at, r: 3 + 7 * noise(seed, 260 + i), flow: i * 19 };
    toss(pour, drop, -v * Math.cos(a), -v * Math.sin(a), hit.t - 0.03 * n);
  }
}

/** Straight down. The road answers in a ring. */
const crater: Shape = (side, hit) => {
  const { t } = hit;
  const wet = smoothStep(0, 0.06, t) * (1 - smoothStep(0.22, 0.6, t));
  if (side.dir < 0)
    side.pour.link(
      { x: -30 - 80 * t, y: -9, r: 15 * wet },
      { x: 30 + 80 * t, y: -9, r: 15 * wet },
    );
  fan(side, hit, { from: 0.24, to: 2.9, speed: 860, girth: 19, jets: 7 });
};

/** A long skid. Almost everything goes over her shoulder. */
const plume: Shape = (side, hit) =>
  fan(side, hit, { from: 0.3, to: 1.32, speed: 1010, girth: 22, jets: 6 });

/** Nothing below to land on, so it leaves in every direction. */
const burst: Shape = (side, hit) =>
  fan(side, hit, { from: -0.7, to: 4.2, speed: 640, girth: 17, jets: 8 });

/** The picture for one blow, by its height and its number. */
export function landing(seed: number, airborne: boolean): Shape {
  if (airborne) return burst;
  return [crater, plume, SHAPES.surf, crater][seed & 3] ?? crater;
}
