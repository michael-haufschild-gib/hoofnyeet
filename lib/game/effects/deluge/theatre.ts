import { smoothStep } from '../../weather/clock';
import type { Act, Props } from './props';

// The pianist waits above the fly loft. The sheep has time to spot it.
function keys(p: Props, a: Act) {
  const { x, y, h, t, size: s, side: d, age, since, approach: k } = a;
  const drop = Math.max(0, (age - 0.32) / 0.55);
  const travel =
    since < 0 ? (drop * drop - 1) * (h + s) : s * t * (2.42 * t - 1.36);
  const press = 1 - 0.31 * Math.sin(Math.min(t * 18, Math.PI));
  const hoof = y + 0.18 * s;
  if (since < 0) {
    const hop = (1 - smoothStep(0, 0.44, age)) * s;
    p.stamp(
      'panicWool',
      x + d * hop,
      hoof - hop,
      s * (0.42 + 0.38 * k),
      d * (1 - k) * 1.1,
      0.95 + 0.06 * Math.sin(32 * age),
    );
  } else {
    p.jam(a);
    p.burst(a, [
      'quaver',
      'tooth',
      'droplet',
      'tooth',
      'bone',
      'tooth',
      'droplet',
    ]);
  }
  p.stamp(
    'grand',
    x - d * t * t * s * 1.64,
    y - 0.25 * s + travel,
    s * 1.07,
    d * (0.42 * (1 - k) - t * 1.8),
    press,
  );
  if (since >= 0) {
    p.stamp(
      'pancake',
      x + d * s * t * 0.24,
      hoof + s * t * (1.65 * t - 1.06),
      s * (0.73 + 0.32 * smoothStep(0, 0.16, t)),
      d * 0.13 * Math.sin(8 * t),
      1 - 0.34 * Math.exp(-t * 10),
    );
  }
}

function chop(p: Props, a: Act) {
  const { x, y, t, approach: k, since, size: s, side: d } = a;
  const press = since < 0 ? 0 : Math.sin(Math.min(16 * t, Math.PI));
  const smear = s * smoothStep(0.37, 1.15, t);
  const spin = (1 - k) * 6.28;
  const stretch = 1 - 0.31 * press + (0.21 * smear) / s;
  p.jam(a, 1.26);
  p.stamp(
    'piglet',
    x - d * (1 - k) * s * 1.2,
    y + smear + (k - 1) * s * 0.78,
    s * (0.08 + 0.95 * k * k),
    d * (spin - 0.15 - t * 0.3),
    stretch,
  );
  p.burst(
    a,
    [
      'sausage',
      'sausage',
      'droplet',
      'tooth',
      'droplet',
      'bone',
      'sausage',
      'droplet',
    ],
    1.31,
  );
}

function teeth(p: Props, a: Act) {
  const { x, y, t, approach: k, since, age, size: s } = a;
  const gap =
    s * (0.19 + 0.42 * (1 - k) + 0.23 * Math.abs(Math.sin(6.6 * age)));
  const snap = smoothStep(0.75, 0.87, age) * (1 - smoothStep(0.01, 0.25, t));
  const bite = gap * (1 - 0.64 * snap);
  const slide = t * t * s * 0.86;
  p.stamp(
    'lowerPlate',
    x,
    y + bite + slide,
    s * 1.19,
    -0.125 * Math.sin(13 * age),
  );
  if (since < 0) p.stamp('goose', x + (1 - k) * s, y, 0.53 * s, age * 5);
  else {
    p.jam(a);
    p.burst(a, ['bone', 'eye', 'sausage', 'droplet', 'tooth']);
    p.stamp(
      'ghost-head',
      x - 0.48 * t * s,
      y - 1.63 * t * s,
      s * 0.6,
      t * 0.6,
      1,
      0.79,
    );
  }
  p.stamp(
    'upperPlate',
    x,
    y - bite + slide,
    s * 1.19,
    0.125 * Math.sin(13 * age),
  );
}

function parade(p: Props, a: Act) {
  const { x, y, t, approach: k, since, size: s, side: d } = a;
  const down = Math.pow(Math.min(1, a.age / 0.87), 4);
  const travel =
    y - s * 0.25 - (1 - down) * (y + s) - Math.sin(t * 6) * s * 0.47;
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * s * 0.33;
    const skip = Math.abs(Math.sin(12 * a.age + 2 * i));
    p.stamp(
      'officeGoose',
      x + dx + d * (1 - k) * s * 1.2,
      y + s * (0.24 - 0.14 * skip) + s * t * t * 2,
      0.42 * s,
      (skip - 0.5) * 0.26 + (dx / s) * t * 7,
      1 - 0.48 * Math.exp(-t * 6) * Number(since >= 0),
    );
  }
  p.stamp(
    'stamp',
    x,
    y * 0.05 + travel * 0.95 + s * t * t * 2,
    s * 1.16,
    0.3 * (k - 1) + t * 0.81,
  );
  p.burst(a, ['tooth', 'stamp', 'bone', 'sausage', 'droplet', 'droplet']);
}

function pulse(p: Props, a: Act) {
  const { x, y, t, since, approach: k, size: s, side: d } = a;
  const lead = Math.sin(14 * a.age) * 0.18 * s;
  for (let i = -1; i <= 1; i++) {
    const dx = (1 - k) * a.w * 0.55 - 0.18 * s * Math.abs(i);
    const dive = t * t * 1.5 * s;
    const dy = s * i * (0.39 + 0.36 * (1 - k)) + lead * (1 - k);
    p.stamp(
      'heartPilot',
      x + d * (dx - s * t * 2.2),
      y + dy + dive,
      i === 0 ? s * 0.9 : s * 0.4,
      (0.68 - 0.46 * i) * (1 - k) + d * t * 4,
    );
  }
  const scythe = t * (2.3 * t - 1.4) * s;
  if (since < 0)
    p.stamp('reaper', x - d * (1 - k) * s * 2, y - s * (1 - k), s * 0.87, 0.19);
  else {
    p.jam(a);
    p.stamp('skeleton', x + scythe, y - s * t, s * 0.73, 5 * t);
    p.burst(a, ['heart', 'bone', 'brain', 'heart', 'droplet', 'heart']);
  }
}

function haunt(p: Props, a: Act) {
  const { x, y, t, since, age, size: s, approach: k } = a;
  p.stamp(
    'grave',
    x,
    y + s * (0.27 + 1.32 * (1 - k) + t * t),
    s * 0.92,
    0.11 * Math.sin(17 * age) * k,
  );
  p.stamp(
    'skeleton',
    x + Math.sin(8 * age) * s * 0.16,
    y - s * (k - 0.68 + 1.71 * t),
    s * 0.92,
    -0.19 + t * 3.11,
  );
  if (since < 0) return;
  p.burst(a, ['bone', 'bone', 'bone', 'tooth', 'eyeball']);
  for (let i = 0; i < 3; i++) {
    const wave = Math.sin(i * 2 + 8 * t);
    p.stamp(
      'ghost-head',
      x + (0.5 * wave + t * (i - 1)) * s,
      y + s * (0.18 - t * 1.52),
      s * (0.6 - 0.13 * i),
      wave * 0.52,
      1,
      0.75,
    );
  }
}

function brawl(p: Props, a: Act) {
  const { x, y, t, size: s, since, side: d, age } = a;
  const wind = 1 - smoothStep(0.47, 0.87, age);
  const punch = wind * wind * s * 2.9 - smoothStep(0.05, 0.87, t) * s * 2.6;
  const passenger = a.live ? 'brainRunner' : 'offended-head';
  const target = since < 0 ? 'ufo' : passenger;
  p.stamp(
    target,
    x - s * d * t * 2.21,
    y + s * (t * (2 * t - 2) + Math.sin(10 * age) * 0.09),
    s * 0.81,
    d * t * 7,
  );
  p.stamp(
    'glove',
    x + d * (punch + 0.36 * s),
    y,
    s * 0.82,
    -0.16 + d * t,
    1,
    1,
    -d,
  );
  p.jam(a);
  p.burst(a, ['eye', 'tooth', 'brain', 'sausage', 'droplet']);
}

function optic(p: Props, a: Act) {
  const { x, y, t, approach: k, size: s, side: d, age } = a;
  const target = y + (1 - k) * s * 1.7 + t * t * s * 1.1;
  const bounce = Math.sin(16 * t) * Math.exp(-3 * t);
  p.jam(a, 1.3);
  for (let i = 0; i < 4; i++) {
    const u = i * 1.571 + 6 * age;
    p.stamp(
      'eyeball-right',
      x + s * 0.54 * Math.cos(u),
      target + s * 0.53 * Math.sin(u),
      s * 0.26,
      u,
    );
  }
  p.stamp(
    'eyeball',
    x + s * d * (1 - k),
    target + s * bounce * 0.36,
    s * (0.28 + 0.73 * k),
    d * (k - 1) * 5.1 - bounce * 0.47,
    1 - bounce * 0.36,
  );
  p.burst(a, ['droplet', 'eye', 'tooth', 'droplet']);
}

function wool(p: Props, a: Act) {
  const { x, y, approach: k, t, size: s, side: d, age } = a;
  const bank = Math.sin(8 * age);
  p.stamp(
    'rescue',
    x,
    y + s * (0.56 - 0.74 * t + t * t * 2),
    s * 1.31,
    bank * 0.19 + t * 0.72,
  );
  for (let i = 0; i < 5; i++) {
    const depth = 1 - i * 0.11;
    const center = x + s * (i - 2) * 0.29;
    const drop = i * 0.11 + 1 - k;
    const fall = y - a.h * drop * drop + s * t * (2.32 * t - 1.52);
    p.stamp(
      i % 2 ? 'sheep' : 'panicWool',
      center + d * s * (1 - k),
      fall,
      s * 0.78 * depth,
      (i - 2) * 0.32 + bank * 0.06 + t * (i - 2) * 2,
    );
  }
  p.burst(a, ['bone', 'tooth', 'pancake', 'droplet']);
}

function pastry(p: Props, a: Act) {
  const { x, y, approach: k, t, side: d, size: s, since } = a;
  const rot = d * 5.3 * (k + t);
  const exit = Math.pow(t, 3);
  const wheel = (1 - k) * a.w * 0.68 + exit * s;
  p.stamp('donut', x + d * wheel, y, s * 1.29, rot);
  // The pig goes through the ring and comes out wearing it, wings and all.
  const inFlight = a.live ? 'piglet' : 'surprisedHead';
  const dressed = a.live ? 'porkchop' : 'piglet';
  p.stamp(
    since < 0 ? inFlight : dressed,
    x - d * wheel,
    y - s * (1 - k),
    s * 0.61,
    -0.24 * rot,
  );
  p.jam(a);
  p.burst(a, ['pastry', 'donut', 'heart', 'droplet', 'pastry']);
}

function orchestra(p: Props, a: Act) {
  const { x, y, approach: k } = a;
  const { size: s, t, side: d, age } = a;
  for (let i = -1; i <= 1; i++) {
    const anchor = (1 - k) * (1 + 0.24 * i);
    const roll = i * s * 0.47;
    p.stamp(
      'grand',
      x + roll + s * t * i,
      y + s * (t * t * 2 - 0.54 * t + 0.34 * i * i) - a.h * anchor,
      s * (0.72 - 0.21 * i * i),
      i * (t * 3 + 0.45) + anchor * d * 3.6,
    );
  }
  p.burst(a, ['quaver', 'tooth', 'tooth', 'droplet', 'quaver', 'bone']);
  p.stamp(
    'pancake',
    x + d * s * t * 0.54,
    y + s * (0.32 + 1.48 * t * t - 0.73 * t),
    s * 0.87,
    Math.sin(age * 8) * 0.13,
  );
}

/** Programmes are independent of physics, with their two sound cues
 * recorded on the exact crash tick. */
export const acts = {
  keys,
  chop,
  teeth,
  parade,
  pulse,
  haunt,
  brawl,
  optic,
  wool,
  pastry,
  orchestra,
};
