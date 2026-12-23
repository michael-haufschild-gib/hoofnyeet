import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, string, type FootAct } from './act';

function pigeon(a: FootAct) {
  const { time: t, back } = a;
  const root = at(a, 'ankle', -26, -6);
  const click = show(t, 0.223, 0.414, 0.456, 0.653);
  const kick = show(t, 0.15, 0.316, 0.353, 0.502);
  const x = root.x - 48 + 35 * click;
  const y = root.y + 57 - 22 * kick;
  // The little rear digit swings out from behind the four walking toes.
  string(back, root.x, root.y, x, y, 25, 0xef7a9a);
  prop(a, 'spat', x, y, 82, -0.23 + click * 0.65 - kick * 0.62, 1, 1, back);
}

function zombie(a: FootAct) {
  const { time: t, floor } = a;
  for (let i = 0; i < 5; i++) {
    const nail = a.pose.bone('nail' + i);
    const wave = t - 0.052 * i;
    const quit = show(wave, 0.157, 0.277, 0.449, 0.627);
    const run = ease(0.151, 0.623, wave);
    const hop = Math.cos(41 * wave);
    const x = nail.x * (1 - run) - 178 * run;
    const y = nail.y * (1 - run) + (floor - 28) * run - 17 * Math.abs(hop);
    prop(a, 'quitter', x, y, 76 * quit, -0.46 * hop);
  }
  const banner = show(t, 0.176, 0.349, 0.674, 0.814);
  const lurch = Math.sin(24 * t);
  prop(
    a,
    'resign',
    -72 + 12 * lurch,
    -62 - 48 * banner,
    163 * banner,
    -0.076 * lurch,
  );
}

function flakes(a: FootAct) {
  const { time: t, front } = a;
  const heel = at(a, 'heel', -20, -20);
  const grate = show(t, 0.115, 0.256, 0.589, 0.713);
  const shake = Math.cos(t * 54);
  prop(
    a,
    'flake',
    heel.x - 9,
    heel.y + 19 * shake,
    142 * grate,
    -0.46 + 0.163 * shake,
  );
  const n = Math.ceil(12 + front.density * 19);
  for (let i = 0; i < n; i++) {
    const time = t - 0.146 - (i % 7) * 0.041;
    const drift = ease(0, 0.543, time);
    const spread = show(time, 0, 0.128, 0.368, 0.56);
    const x = heel.x + drift * (116 + 162 * Math.cos(i * 7.3));
    const y =
      heel.y -
      Math.sin(drift * Math.PI) * (48 + 143 * Math.abs(Math.sin(i))) +
      89 * drift;
    const size = (i % 2 ? 9 : 16) * spread;
    front.strip(
      x,
      y,
      size,
      size * 0.74,
      (i % 2 ? -10 : 11) * drift,
      i % 3 ? 0xffefbc : 0xf9bd78,
      spread,
    );
  }
}

function corners(
  a: FootAct,
  x: number,
  y: number,
  size: number,
  strength: number,
) {
  const { front } = a;
  for (let i = 0; i < 4; i++) {
    const dx = i % 2 ? 1 : -1;
    const dy = i > 1 ? 1 : -1;
    const cx = x + size * dx;
    const cy = y + size * dy;
    front.strip(cx - 10 * dx, cy, 24, 6, 0, 0x331932, strength);
    front.strip(cx, cy - 10 * dy, 6, 24, 0, 0x331932, strength);
    front.strip(cx - 10 * dx, cy, 22, 3, 0, 0xffffff, strength);
    front.strip(cx, cy - 10 * dy, 3, 22, 0, 0xffffff, strength);
  }
}

function clap(a: FootAct, x: number, y: number) {
  const { time: t } = a;
  const close = show(t, 0.459, 0.562, 0.706, 0.781);
  const angle = -0.38 + 0.66 * ease(0.576, 0.632, t);
  const w = 85 * close;
  prop(a, 'clap', x, y, w);
  prop(
    a,
    'hinge',
    x + 0.4 * w * (Math.cos(angle) - 1),
    y + w * (-0.414 + 0.4 * Math.sin(angle)),
    w,
    angle,
  );
}

function director(a: FootAct) {
  const { time: t } = a;
  const heel = at(a, 'heel', -7, -28);
  const cue = show(t, 0.126, 0.262, 0.472, 0.595);
  prop(
    a,
    'speaker',
    heel.x - 5,
    heel.y,
    103 * cue,
    -0.11 + 0.108 * Math.cos(47 * t),
  );
  const zoom = show(t, 0.283, 0.491, 0.664, 0.783);
  const nail = a.pose.bone('nail1');
  const x = nail.x + 25 * zoom;
  const y = nail.y - 72 * zoom;
  prop(a, 'toe', x, y, 164 * zoom, -0.11 * zoom);
  corners(a, x, y, 91 - 34 * zoom, show(t, 0.199, 0.339, 0.684, 0.788));
  clap(a, x + 7, y - 48);
}

function executive(a: FootAct) {
  const { time: t, front } = a;
  const heel = at(a, 'heel', -11, -19);
  const laughter = show(t, 0.089, 0.216, 0.642, 0.78);
  const heckle = show(t, 0.21, 0.394, 0.62, 0.714);
  const hook = ease(0.611, 0.698, t);
  // The applause button has recruited three very obliging digits.
  for (let i = 0; i < 3; i++) {
    const cue = t - 0.043 * i;
    const jump = Math.abs(Math.sin(23 * cue));
    const appear = show(cue, 0.115, 0.224, 0.517, 0.73);
    prop(
      a,
      'toe',
      -75 + i * 24,
      35 - 12 * jump,
      58 * appear,
      0.24 * Math.sin(24 * cue),
    );
  }
  prop(
    a,
    'applause',
    heel.x + 2,
    heel.y - 71 * laughter,
    136 * laughter,
    -0.11,
    0.87 + 0.13 * Math.sin(46 * t),
  );
  const x = 69 * (1 - hook) + heel.x * hook;
  const y = -87 * (1 - hook) + heel.y * hook;
  prop(a, 'boo', x, y, 136 * heckle, 0.145 * Math.sin(22 * t) - 0.74 * hook);
  front.print(
    'fist',
    x - 28,
    y - 31,
    61 * show(t, 0.533, 0.602, 0.664, 0.701),
    -0.88,
  );
}

/** Five independently streamed original surprise acts. */
export const guestShoes = { pigeon, zombie, flakes, director, executive };
