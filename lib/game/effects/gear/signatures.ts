import { smoothStep } from '../../weather/clock';
import type { Players } from './players';
import type { Stage, Power, performance } from './motion';

type Beat = NonNullable<ReturnType<typeof performance>>;
type Act = (p: Players, d: Stage, b: Beat, strength: number) => void;

// The false teeth chase the curve of the top gum while it snaps shut.
// Second and third revolutions tear off more expensive parts.
const teeth: Act = (p, d, b, n) => {
  const { side, px, ax, ay, s, size } = d;
  const { t, alpha, hit } = b;
  const angle = (n % 2 ? 1 : -1) * t * 3.2 - 1.6;
  p.print(
    'gear/dentures',
    ax + px * 0.12 * Math.cos(angle),
    ay + 0.39 * px * Math.sin(angle),
    px * (0.82 + 0.26 * hit),
    -0.23 * side,
    alpha,
    -side,
    0.89 + 0.26 * hit,
  );
  if (t > 0.18)
    p.spray(
      d,
      ['tooth', 'jam', 'bone', 'tooth', 'eye'],
      t - 0.18,
      alpha,
      42 * n,
      0.75 + n * 0.23,
    );
  const flies = Math.floor(4 * p.density);
  for (let i = 0; i < flies; i++) {
    const a = angle + i * 2.3;
    p.print(
      'tooth',
      s.x + size * Math.cos(a) * 0.83,
      s.y + size * Math.sin(a) * 0.61,
      size * 0.17,
      a,
      alpha,
    );
  }
};

const copies: Act = (p, d, b, n) => {
  const { side, s, size, px, ax, ay } = d;
  const { t, alpha, hit } = b;
  const count = Math.min(n, 2 + Math.round(2 * p.density));
  for (let i = 0; i < count; i++) {
    const v = Math.max(0, t - 0.06 * i);
    const curl = Math.min(1.5, v * 1.85);
    const x = s.x + side * (i % 2 ? 1 : -1) * size * (0.13 + 0.9 * curl);
    const y = s.y - size * (0.97 * Math.sin(curl * 2.8) + i * 0.09);
    const rot = (i % 2 ? 1 : -1) * v * 1.15;
    const ink = i % 2 ? 0xd7166d : 0x008cb9;
    const width = px * (0.43 + 0.21 * v);
    p.strip(x + 3, y + 4, width, width * 1.27, rot, 0x31092e, alpha * 0.79);
    p.strip(x, y, width, width * 1.27, rot, 0xfff9e2, alpha);
    p.print(
      i % 2 ? 'grinFace' : 'wailFace',
      x,
      y,
      width * 0.95,
      rot,
      alpha,
      1,
      1,
      ink,
    );
  }
  p.print(
    'gear/carbon',
    ax,
    ay + px * (0.18 + 0.13 * hit),
    px,
    -side * hit * 0.17,
    alpha,
    -side,
    1 - 0.23 * hit,
  );
};

const whirl: Act = (p, d, b) => {
  const { s, size, ax, ay, px } = d;
  const { t, alpha, hit } = b;
  const count = Math.round(4 + 5 * p.density);
  for (let i = 0; i < count; i++) {
    const a = 1.95 * i + t * 7;
    const r = 0.39 + 0.12 * (i % 5) + 0.24 * Math.cos(a);
    const part = i % 4 === 1 ? 'tooth' : i % 3 ? 'soap' : 'swimring';
    p.print(
      part,
      s.x + size * Math.cos(a) * r,
      s.y + size * Math.sin(a) * r,
      size * (0.19 + 0.098 * (i % 3)),
      a * 0.84,
      alpha,
    );
  }
  p.print(
    'gear/flush',
    ax,
    ay + px * (0.85 - 0.52 * Math.sin(t * 3.14)),
    px,
    hit * 0.24,
    alpha,
    1,
    0.98 + 0.14 * Math.sin(t * 6),
  );
};

const nightclub: Act = (p, d, b, n) => {
  const { s, size, ax, ay, px } = d;
  const { t, alpha, hit } = b;
  const origin = ay + px * (0.18 - hit * 0.17);
  p.strip(
    ax,
    (s.top + origin) * 0.5,
    5,
    Math.max(0, origin - s.top),
    0,
    0x411a46,
    alpha,
  );
  p.print(
    'gear/disco',
    ax,
    origin,
    px * (1 + 0.19 * hit),
    0.26 * Math.sin(t * 8),
    alpha,
  );
  const colors = [0xffc11a, 0xf95597, 0x42dcf6];
  for (let i = 0; i < 5; i++) {
    const a = t * 2.6 + 1.256 * i + n * 0.44;
    const x = s.x + size * Math.sin(a),
      y = s.y + 0.65 * size * Math.cos(a);
    p.print(
      i % 2 ? 'skullFace' : 'shadesFace',
      x,
      y,
      size * (0.27 + 0.07 * Math.sin(a)),
      a - t * 0.74,
      alpha,
      1,
      1,
      colors[i % 3],
    );
  }
};

const prince: Act = (p, d, b, n) => {
  const { px, ax, ay, side, s, size } = d;
  const { alpha, t, hit } = b;
  const pull = 0.26 * smoothStep(0.16, 0.43, t);
  const x = ax + side * px * (pull - 0.34 * hit);
  const y = ay + 0.23 * px * Math.sin(1.4 + t * 4.4);
  const dx = x - s.x,
    dy = y - s.y - 0.16 * size;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  p.strip(
    x - dx * 0.5,
    y - dy * 0.5,
    length,
    px * 0.153,
    angle,
    0x420b31,
    alpha,
  );
  p.strip(
    x - dx * 0.5,
    y - dy * 0.5,
    length,
    px * 0.122,
    angle,
    0xf23467,
    alpha,
  );
  p.print(
    'gear/frog',
    x,
    y,
    px * (1 + 0.165 * hit),
    side * 0.155,
    alpha,
    -side,
    0.94 + 0.14 * hit,
  );
  if (t > 0.14)
    p.spray(
      d,
      ['heart', 'bouquet', 'heart', 'droplet'],
      t - 0.14,
      alpha,
      383,
      n * 0.64,
    );
};

const boxing: Act = (p, d, b, n) => {
  const { px, ax, ay, side, s, near } = d;
  const { t, alpha, hit } = b;
  const y = ay + px * (0.4 - 0.55 * hit);
  p.print(
    'gear/cod',
    ax,
    y,
    px * (1 + 0.12 * hit),
    -0.3 * side + side * hit * 0.63,
    alpha,
    -side,
  );
  const gloves = n === 2 ? 2 : 1;
  for (let i = 0; i < gloves; i++) {
    const punch = Math.sin(Math.PI * smoothStep(i * 0.16, 0.52 + i * 0.16, t));
    const x = ax + (s.x + side * near * 0.81 - ax) * punch;
    const height = y + (s.y - y) * punch + px * (i - 0.5) * 0.23;
    p.print(
      'glove',
      x,
      height,
      px * (0.44 + 0.32 * punch),
      side * (i ? 0.47 : 0.3) - 0.2,
      alpha,
      side,
    );
  }
  if (t > 0.17)
    p.spray(
      d,
      ['tooth', 'tooth', 'eye', 'splat'],
      t - 0.17,
      alpha,
      513 + n,
      1.35,
    );
};

/** Six signature gags, each attached to its own physical response. */
export const STUNTS: Record<Power, Act> = {
  dentures: teeth,
  carbon: copies,
  flush: whirl,
  disco: nightclub,
  frog: prince,
  cod: boxing,
};
