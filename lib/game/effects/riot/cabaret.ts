import { type Action, link, socket } from './scene';
import { smoothStep } from '../../weather/clock';

/** The hat genuinely loses its magician in the middle of this flourish. */
export const presto: Action = (d) => {
  const hat = socket(d, 1);
  if (!hat) return;
  const { age, back, front, alpha, r } = d;
  const mouth = hat.y - hat.h * 0.33;
  d.lights.paint(d, 'music', hat.x, mouth, r * 1.3, 1);
  const flash = smoothStep(0.24, 0.36, age) * (1 - smoothStep(0.46, 0.75, age));
  back.print(
    'ghost-portal-ring',
    hat.x,
    mouth,
    r * 1.29,
    -age * 4,
    alpha,
    1,
    0.49,
  );
  for (let i = 0; i < 8; i++) {
    const phase = (i * 0.193 + d.t * 2.64) % 1;
    const turn = i * 2.4 + age * 2.3;
    const dx = r * (0.32 + phase) * Math.cos(turn);
    const dy = r * (phase * 0.63 + flash * 0.3);
    front.print(
      i % 3 ? 'tooth' : 'quaver',
      hat.x + dx,
      mouth - dy,
      r * (0.16 + 0.16 * flash),
      turn,
      (1 - phase) * alpha,
    );
  }
};
/** A train of smaller top-hatted swans shadows the dancer's stage marks. */
export const waltz: Action = (d) => {
  const { x, y, back, t, r, alpha } = d;
  for (let i = 0; i < 4; i++) {
    const u = t - i * 0.061;
    const xx = x + r * (u * 4.43 - 2.49);
    const bob = Math.sin(u * 12);
    const yy = y - r * (0.29 + i * 0.31 + 0.33 * Math.abs(bob));
    back.print('goose', xx, yy, r * (0.61 + i * 0.029), -0.34 * bob, alpha);
    back.print(
      'topHat',
      xx + r * 0.07,
      yy - r * 0.31,
      r * 0.27,
      0.41 * bob,
      alpha,
    );
  }
};

/** Puffs of brass and valves in the direction of the bell. */
export const brass: Action = (d) => {
  const horn = socket(d);
  if (!horn) return;
  const x = horn.x + 48,
    y = horn.y - 38;
  d.lights.paint(d, 'music', x, y, d.r * 1.62, 0, 0.42, horn.angle);
  for (let i = 0; i < 5; i++) {
    const t = (d.t * 1.41 + i * 0.206) % 1;
    d.front.print(
      'quaver',
      x + d.r * 1.52 * t,
      y - d.r * Math.sin(t * 3.7) * 0.45,
      d.r * (0.16 + t * 0.38),
      t * 2.3,
      d.alpha * (1 - t * t),
    );
  }
};

/** Keep the two eyes tied together until the nerve finally snaps. */
export const tendon: Action = (d) => {
  const left = socket(d),
    right = socket(d, 1);
  if (!left || !right) return;
  const { front, alpha, t } = d;
  const dx = right.x - left.x,
    dy = right.y - left.y;
  const loose = Math.max(0, 1 - Math.hypot(dx, dy) / 491);
  const tint = front.gentle ? 0x39fce2 : 0xfa4381;
  let y = left.y;
  for (let i = 1; i <= 8; i++) {
    const u = i / 8;
    const yy =
      left.y +
      u * dy +
      loose * Math.sin(u * Math.PI) * (48 + 21 * Math.sin(t * 21 + u * 6));
    const x = left.x + dx * (u - 0.125);
    link(front, x, y, dx / 8, yy - y, 14, 0x431331, alpha);
    link(front, x, y, dx / 8, yy - y, 8, tint, alpha);
    link(front, x, y + 1, dx / 8, yy - y, 2, 0xffe5c0, alpha);
    y = yy;
  }
};
