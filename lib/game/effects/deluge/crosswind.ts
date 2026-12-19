import { noise } from '../../catalogue/escalation';
import {
  boostPower,
  lastBoost,
  type Boost,
} from '../../catalogue/encores/banking';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import { STORM } from '../../acts/deluge';
import type { Act, Props } from './props';

// Let flecks fly off the side but fade them before the score and pads.
function clearance(shot: ArcadeShot, x: number, y: number, size: number) {
  if (x < -size || x > shot.w + size) return 0;
  const pad = Math.min(y - shot.top, shot.bottom - y);
  return smoothStep(size * 0.5, size * 1.3, pad);
}

// A flock leaves the wreck every 96 metres. Road travel carries the beads
// past the camera. A rebound bends the wake.
function streaks(
  p: Props,
  shot: ArcadeShot,
  w: CrashFrame,
  unit: number,
  count: number,
  ink: string,
) {
  const vx = w.velocityX ?? 0;
  const rush = smoothStep(380, 1240, Math.abs(vx));
  if (!rush) return;
  const side = Math.sign(vx);
  const road = (side * w.focusX) / 960;
  const pitch = Math.max(-0.22, Math.min(0.22, (w.velocityY ?? 0) / 2700));
  const rim = Math.max(shot.loupe ?? 0, unit * 0.104);
  for (let i = 0; i < count; i++) {
    const pass = road - 0.082 * i;
    const lap = Math.floor(pass);
    const t = pass - lap;
    const spread = noise(lap, i) - 0.5;
    const travel = unit * t * (0.63 + 0.13 * spread);
    const x = shot.x - side * (rim + unit * 0.05 + travel);
    const y = shot.y + unit * 0.055 + travel * (0.22 + 0.4 * spread - pitch);
    const fade = smoothStep(0, 0.095, t) * (1 - smoothStep(0.62, 1, t));
    const size = unit * (0.064 - 0.009 * i);
    p.stamp(
      ink,
      x,
      y,
      size,
      side * (1.35 + pitch - 0.4 * spread),
      1,
      rush * fade * 0.72 * clearance(shot, x, y, size),
    );
  }
}

// The paid jet spits one gold molar. Its two trailing beads describe
// the same parabola with a short delay, even if we seek into the fall.
function molar(
  p: Props,
  shot: ArcadeShot,
  boost: Boost,
  age: number,
  unit: number,
  ink: string,
) {
  const power = boostPower(boost.points);
  const run = 0.34 + 0.21 * power;
  const rim = Math.max(shot.loupe ?? 0, unit * 0.104);
  for (let i = 0; i < 3; i++) {
    const t = (age - 0.026 * i) / 0.37;
    if (t <= 0 || t >= 1) continue;
    const x = shot.x - rim - unit * (0.035 + run * t);
    const y = shot.y + unit * t * (0.68 * t - 0.56);
    const size = unit * (0.047 + power * 0.012 - 0.011 * i);
    const spin = i ? Math.atan2(run, 1.36 * t - 0.56) : t * 8.6;
    const fade = smoothStep(0, 0.08, t) * (1 - smoothStep(0.73, 1, t));
    p.stamp(
      i ? ink : 'tooth',
      x,
      y,
      size,
      spin,
      1,
      fade * clearance(shot, x, y, size),
    );
  }
}

/** Leave the sky to the booked performer. Only travel and a paid
 * launch can throw anything off the back of the live rig. */
export function wreckTrail(
  p: Props,
  shot: ArcadeShot,
  w: CrashFrame,
  density: number,
  gentle: boolean,
) {
  if (shot.cutaway !== undefined || w.show?.stomp || w.settled) return;
  const unit = Math.min(shot.w, Math.max(190, shot.bottom - shot.top), 480);
  const ink = gentle ? 'wing-right' : 'droplet';
  streaks(p, shot, w, unit, 2 + Math.round(2 * density), ink);
  const boost = w.show?.bank && lastBoost(w.show.bank);
  if (boost && w.time - boost.at < 0.43)
    molar(p, shot, boost, w.time - boost.at, unit, ink);
}

// Archived cuts retain the original six showers, including the loose heads.
const flotsam = [
  'wedge',
  'bone',
  'herring',
  'piano',
  'sheep',
  'sausage',
  'heartPilot',
  'tooth',
  'eyeball',
  'quack',
  'eyeball-up',
  'frosty',
  'donut',
  'ghost',
  'quaver',
  'brain',
  'bonepile',
  'heart',
  'panicWool',
  'eggatha',
  'grave',
  'cabinet',
  'crown',
  'pastry',
  'moustache',
  'offended-head',
  'soap',
  'cheese',
] as const;

/** Falling scenery races the player in the opposite direction. Items
 * on the near plane cross first. All members of a flock get the same wind. */
export function crosswind(p: Props, a: Act, density: number) {
  const { h, w, size: s, age, seed } = a;
  const count = Math.round(6 + 11 * density);
  for (let i = 0; i < count; i++) {
    const part = flotsam[Math.floor(noise(seed, 600 + i) * flotsam.length)];
    const depth = 0.16 + (0.84 * i) / count;
    const shift = noise(seed, i + 25);
    const t = (age + 0.73 * (1 - depth) - 1.27 * shift) / (0.57 + 1 - depth);
    if (t <= 0 || t > 1 || !part) continue;
    const from = w * (0.09 + 1.16 * noise(seed, i + 140));
    const x = from - (t - 0.15) * w * (0.15 + 0.47 * depth);
    const y = (0.93 * t * t + 0.49 * t - 0.18) * h;
    const r = s * (0.049 + 0.455 * depth * depth);
    const scale = r * (0.62 + t * 0.73);
    const tilt = (i % 2 ? 1 : -1) * (t * 6.1 + shift);
    p.stamp(part, x, y, scale, tilt, 1, a.fade * (0.48 + 0.52 * depth));
  }
}

const clouds = [
  ['sausage', 'heart', 'droplet', 'eyeball-right'],
  ['tooth', 'bone', 'droplet', 'brain'],
  ['heartPilot', 'heart', 'eye', 'tooth'],
  ['droplet', 'bone', 'panicEgg', 'ghost-head'],
  ['quaver', 'eyeball', 'droplet', 'bone'],
];

/** Launch a fresh flock directly out of the real hit. Receipt ages
 * follow the reference clock, including pause, hit-stop and exported clips. */
export function shrapnel(
  p: Props,
  shot: ArcadeShot,
  index: number,
  age: number,
  density: number,
) {
  const group = clouds[index % clouds.length];
  if (!group || age < 0 || age > 0.87) return;
  const count = Math.ceil(6 + density * 7);
  const fade = 1 - smoothStep(0.54, 0.87, age);
  const size = Math.min(shot.w, shot.h, 810);
  for (let i = 0; i < count; i++) {
    const seed = noise(index + 2909, i);
    const angle = i * 2.4 + seed;
    const reach = age * (1 - age * 0.37) * (0.45 + seed * 1.48) * size;
    const x = shot.x + Math.cos(angle) * reach - size * age * 0.31;
    const y =
      shot.y + Math.sin(angle) * reach + size * age * (age * 1.3 - 0.49);
    const key = group[i % group.length];
    if (key)
      p.stamp(
        key,
        x,
        y,
        (0.041 + 0.088 * seed) * size,
        angle + age * (i + 6),
        0.98,
        fade,
      );
  }
}

/** Small residual glints bridge gaps without extending the stunt window. */
export function kickTime(time: number) {
  return (
    smoothStep(0.06, STORM.start, time) *
    (1 - smoothStep(STORM.start + STORM.count * STORM.gap - 0.5, 13.56, time))
  );
}
