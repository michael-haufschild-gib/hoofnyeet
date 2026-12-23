import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { RIM, type Shape } from './bed';
import { toss } from './jet';

/** The bed has an opinion about being jumped on. */
export const salute: Shape = ({ pour, dir, seed }, { t, power }) => {
  const late = dir < 0 ? 0.07 : 0;
  const age = t - late;
  const up = spring(age, 9, 15);
  const point = spring(age - 0.2, 13, 24);
  const melt = smoothStep(0.72, 1.25, age);
  const size = 1.12 * power * up * (1 - 0.5 * melt);
  if (age <= 0) return;
  const lean = dir * 0.1 + 0.12 * Math.sin(age * 19) * Math.exp(-3 * age);
  const c = Math.cos(lean) * size;
  const s = Math.sin(lean) * size;
  const at = (x: number, y: number, r: number, flow: number) => ({
    x: dir * 118 + x * dir * c - y * s,
    y: Math.min(-4, RIM + 26 + x * dir * s + y * c * (1 - 0.6 * melt)),
    r: r * size * (1 + 0.25 * melt),
    flow: flow - 80 * age,
  });
  const base = { x: dir * 66, y: RIM + 4, r: 17 * up * (1 - melt) };
  pour.link(base, at(0, -22, 19, 40));
  pour.link(at(0, -22, 19, 40), at(1, -58, 27, 80));
  for (let i = 0; i < 4; i++) {
    const x = -23 + 15.5 * i;
    const long = i === 1 ? 74 * point : 7;
    const knuckle = -80 - (i === 1 || i === 2 ? 4 : 0);
    pour.link(at(x, knuckle, 10.5, 110), at(x, knuckle - long, 9.6, 150));
  }
  pour.link(at(33, -48, 11, 90), at(8, -57 - 3 * point, 9.5, 120));
  for (let i = 0; i < 3; i++) {
    const n = noise(seed, 30 + i);
    const slip = 50 * smoothStep(0.2 + 0.2 * n, 1.1, age);
    const x = -20 + 19 * i;
    pour.link(at(x, -34, 6, 60), at(x, -30 + slip, 3 + 2.5 * n, 60 - slip));
  }
  for (let i = 0; i < 5; i++) {
    const n = noise(seed, 50 + i);
    const from = { x: dir * (84 + 16 * i), y: RIM, r: 5 + 6 * n };
    const vx = dir * (90 * i - 60 + 160 * n);
    toss(pour, from, vx, -520 - 330 * n, age - 0.02 * i);
  }
};

/** Rubber: from nothing to one, with a wobble on arrival. */
function spring(t: number, stiff: number, beat: number) {
  return t <= 0 ? 0 : 1 - Math.exp(-stiff * t) * Math.cos(beat * t);
}
