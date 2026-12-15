import type { Action } from './scene';
import { socket } from './scene';

/** A pronged manhole cover lifts off, leaving an indignant cloud of beans. */
export const geyser: Action = (d) => {
  const { front, back, x, y, r, t, alpha, age } = d;
  const cap = socket(d);
  const arc = Math.sin(Math.PI * t);
  back.print('vinyl', x, y, r * 0.87, 0, alpha, 1, 0.35);
  for (let i = 0; i < 4; i++) {
    const side = i - 1.5;
    const xx = x + side * r * (0.11 + t * 0.49);
    const yy = y - r * (arc * (1.34 - Math.abs(side) * 0.29));
    back.print(
      'bean-propulsion-cloud',
      xx,
      yy,
      r * (0.24 + arc * 0.48),
      -0.7 + side * 0.48,
      alpha * 0.82,
      1,
      0.72 + arc * 0.57,
    );
    front.print(
      i % 2 ? 'tooth' : 'bone',
      xx,
      yy - r * arc * 0.32,
      r * 0.18,
      side * age * 14,
      alpha,
    );
  }
  if (cap)
    front.print(
      'topHat',
      cap.x,
      cap.y - cap.h * (0.43 + arc * 0.73),
      r * 0.49,
      -0.45 + 6 * t,
      alpha,
    );
};
