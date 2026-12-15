import { type Action, type Scene, socket, link } from '../scene';
import { smoothStep } from '../../../weather/clock';

/** Chunks follow the receding seat row until the plane clears the stomach. */
export const takeoff: Action = (d) => {
  const tummy = socket(d),
    plane = socket(d, 1);
  if (!tummy || !plane) return;
  const { age, r, alpha, back } = d;
  const draw = Math.min(1, age * 4.15);
  const depth = Math.min(1, 361 / Math.max(Math.abs(tummy.x - plane.x), 1));
  const engineX = plane.x + plane.w * 0.215;
  for (let i = 0; i < 11; i++) {
    const t = (i * 0.091 + age * 2.13) % 1;
    const drift = r * Math.sin(t * 5.48 + i * 2.91);
    const pos = draw * (1 - t * depth);
    const x = tummy.x + (engineX - tummy.x) * pos;
    const y =
      tummy.y +
      (plane.y - tummy.y) * pos +
      drift * (0.098 + 0.366 * t) +
      r * t * t * 0.361;
    back.print(
      i % 3 ? 'droplet' : 'hotcakes',
      x,
      y,
      r * (0.23 - 0.131 * t),
      age * 16 + i,
      alpha * (1 - t * t),
    );
  }
  if (age < 0.28) d.lights.strand(d, tummy, plane, r * 0.08, -0.61);
};

function swing(d: Scene, side: number, px: number) {
  const { r, x, y, front, alpha, t } = d;
  const reach = side * (px - x);
  const aim = smoothStep(38, 108, reach);
  const fire = Math.sin(aim * Math.PI * 0.87);
  const lean = fire * 0.42 + smoothStep(0.75, 1, t);
  const cx = x + side * r * (1.17 + 0.159 * aim - 0.052 * fire);
  const lift = Math.max(0, (aim - 0.45) * 1.81);
  const cy = y + 0.32 * r - lift * r * 0.26;
  const fade = alpha * (1 - smoothStep(0.73, 0.945, t));
  front.print('tennisDoc', cx, cy, r * 1.14, -side * lean, fade, -side);
  if (aim > 0.71)
    for (let i = 0; i < 3; i++) {
      const a = -2.14 + i * 0.58;
      const dx = r * 0.335 * Math.cos(a);
      const dy = r * 0.37 * Math.sin(a);
      front.strip(
        cx - side * r * 0.46 + dx,
        cy - r * 0.367 + dy,
        r * 0.047,
        r * 0.224,
        a + 1.56,
        fade < 0.4 ? 0xfffc22 : 0xfcec79,
        fade,
      );
    }
}

/** The dogs actually watch the eye. Its direction can change mid-serve. */
export const rackets: Action = (d) => {
  const b = socket(d);
  if (!b) return;
  swing(d, -1, b.x);
  swing(d, 1, b.x);
  d.back.print('bone', d.x, d.y + d.r * 0.54, d.r * 0.72, 1.6, d.alpha);
};

/** The umbrella has a little weather system of its own. */
export const downpour: Action = (d) => {
  const kite = socket(d);
  if (!kite) return;
  const { r, x, age, t, front, alpha } = d;
  const over = kite.x + r * 0.12;
  const cloud = kite.y - r * 0.35;
  d.lights.paint(d, 'plasma', over, cloud, 0.32 * r, 0);
  for (let i = 0; i < 17; i++) {
    const u = (3 * age + i * 0.359) % 1;
    const dx = (((i * 7) % 17) / 17 - 0.47) * r;
    const fade = (1 - u * u) * alpha;
    front.print(
      i % 6 ? 'droplet' : 'heart',
      over * (1 - u) + x * u + dx,
      cloud + r * (u * u * 1.46 - 0.047 * Math.sin(i + t)),
      r * (0.258 - 0.121 * u),
      0.29 - u * 0.51,
      fade,
    );
  }
};

/** Bellows, hose, muzzle and tail share one rhythm. A stubborn last knot
 * launches the real animal through the man who tied it. */
export const inflation: Action = (d) => {
  const { x, y, r, front, alpha, age } = d;
  const pressure = smoothStep(0.047, 0.9, age);
  const stroke = Math.max(0, -Math.cos(22 * age));
  const pop = smoothStep(0.92, 0.98, age);
  const gone = alpha * (1 - pop);
  const px = x - r * 0.723,
    py = y + r * (0.093 + 0.188 * stroke);
  const bark = 0.21 + pressure * 0.978;
  const cx = x + r * (0.58 + 0.106 * pressure);
  const cy = y + r * (0.18 - 0.53 * pressure - 0.09 * stroke);
  front.print(
    'pieClown',
    px - r * 0.186,
    py - r * 0.746,
    r,
    0.106 - 0.21 * stroke,
    alpha * 0.98,
  );
  front.print(
    'footPump',
    px,
    py,
    r * 0.88,
    -0.006,
    gone,
    1,
    0.963 - 0.18 * stroke,
  );
  const dx = cx - 0.31 * r * bark - px,
    dy = cy - py;
  link(front, px, py, dx, dy, r * 0.103, 0x43142a, gone);
  link(front, px, py, dx, dy, r * 0.06, 0xfa6297, gone);
  front.print(
    'dachshund',
    cx,
    cy,
    r * bark,
    -0.17 * stroke,
    gone,
    -1,
    1 + 0.14 * stroke,
  );
  if (pressure > 0.44)
    front.print(
      'ribbon',
      cx + r * 0.233,
      cy - r * 0.086,
      r * 0.43 * pressure,
      age * 5,
      gone,
    );
};
