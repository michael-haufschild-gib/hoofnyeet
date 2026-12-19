import { smoothStep } from '../../../weather/clock';
import { socket, link, type Action, type Scene } from '../scene';

/** The gloves carry long speed lines that concertina as the gap closes. */
export const haymakers: Action = (d) => {
  const prize = socket(d);
  if (!prize) return;
  for (const n of [1, 2]) {
    const glove = socket(d, n);
    if (!glove) continue;
    const side = n === 1 ? -1 : 1;
    const gap = Math.abs(glove.x - prize.x);
    const reach = Math.min(230, gap * 0.66);
    const alpha = d.alpha * (1 - smoothStep(0.4, 0.69, d.age));
    for (let i = -2; i <= 2; i++) {
      const y = glove.y + i * glove.h * 0.147;
      const dx = side * reach * (1 - 0.14 * Math.abs(i));
      link(
        d.back,
        glove.x,
        y,
        dx + side * glove.w * 0.45,
        -i * 4,
        8,
        0x5e151d,
        alpha,
      );
      link(
        d.back,
        glove.x,
        y,
        dx + side * glove.w * 0.42,
        -i * 4,
        4,
        0xffda48,
        alpha,
      );
    }
  }
};

/** Gas pushing out of the seams follows the real over-inflating body.
 * When it ruptures the smoke ring stays at the scene of the crime. */
export const overpressure: Action = (d) => {
  const p = socket(d);
  if (!p) return;
  const burst = smoothStep(0.53, 1.01, d.age);
  const x = p.x + (d.x - p.x) * burst,
    y = p.y + (d.y - p.y) * burst;
  const radius = Math.max(p.w, p.h) * 0.41 + burst * 203;
  const count = d.front.density < 0.68 ? 4 : 7;
  for (let j = 0; j < count; j++) {
    const a = (j * Math.PI * 2) / count + d.age * 1.19;
    const pulse = Math.sin(a * 6 + d.age * 24);
    const size = d.r * (0.293 + 0.21 * burst + 0.083 * pulse);
    d.back.print(
      'bean-propulsion-cloud',
      x + Math.cos(a) * radius,
      y + Math.sin(a) * radius,
      size,
      a,
      d.alpha,
      0.93,
      0.91 + 0.15 * pulse,
    );
  }
  d.lights.paint(d, 'foam', x, y, radius * 1.5);
};

function tendon(d: Scene, n: number) {
  const p = socket(d, n),
    q = socket(d, n + 1);
  if (!p || !q) return;
  const dx = q.x - p.x,
    dy = q.y - p.y;
  const distance = Math.hypot(dx, dy);
  const stretch = smoothStep(185, 382, distance);
  const pulled = 1 - smoothStep(0.55, 0.77, d.age);
  const alpha = d.alpha * pulled * (1 - stretch);
  const width = 9 - 6 * stretch;
  const filling = d.front.gentle ? 0xffca35 : 0xe83147;
  const sag = Math.max(0, 180 - distance) * 0.5 + Math.sin(d.age * 31 + n) * 12;
  const x = p.x + dx * 0.5,
    y = p.y + dy * 0.5 + sag;
  for (const target of [p, q]) {
    link(
      d.front,
      target.x,
      target.y,
      x - target.x,
      y - target.y,
      width * 1.8,
      0x4d1933,
      alpha,
    );
    link(
      d.front,
      target.x,
      target.y,
      x - target.x,
      y - target.y,
      width,
      filling,
      alpha,
    );
  }
  d.front.print('sausage', x, y, 61 * (1 - stretch), Math.atan2(dy, dx), alpha);
}

/** The pendulum links stretch, snap and part with their own motion. */
export const gutSwing: Action = (d) => {
  tendon(d, 0);
  tendon(d, 1);
  const hammer = socket(d);
  if (!hammer) return;
  const bend = Math.sin(d.t * Math.PI);
  d.back.print(
    'splat',
    hammer.x + 33,
    hammer.y - 42,
    hammer.w * (0.8 + bend * 0.72),
    d.t * 2,
    d.alpha,
  );
};
