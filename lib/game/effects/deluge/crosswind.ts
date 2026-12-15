import { noise } from '../../catalogue/escalation';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import { STORM } from '../../acts/deluge';
import type { Act, Props } from './props';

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
