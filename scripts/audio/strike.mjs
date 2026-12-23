// The shoe never trusts a predicted touchdown. Both halves of this dry
// dive and wet strike are clocked independently from the recorded events.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SOLE_OFFSET } from '../../lib/game/audio/mix/strike.ts';
import recordings from '../../assets/audio/footsteps/recordings.json' with { type: 'json' };
import { fixed, pcm, printShoe, rate, samples } from './master.mjs';

const cache = new Map();
const ms = (n) => samples(n / 1000);
const rush = [
  // [take, onset ms, trim ms, span ms, speed, gain, pan, speed slide, attack ms, high pass Hz]
  ['wind', 0, 282, 307, 1.72, 0.59, 0, -0.34, 89, 148],
  ['wind', 20, 355, 260, 1.38, 0.29, -0.85, -0.35, 88, 340],
  ['wind', 53, 422, 237, 1.45, 0.29, 0.85, -0.35, 84, 330],
  ['swing', 9, 25, 211, 1.21, 0.13, 0, -0.57, 48, 110],
  ['gust', 52, 28, 250, 0.9, 0.51, 0, -0.26, 48, 145],
  ['dive', 102, 0, 165, 1.71, 0.55, 0, -0.58, 35, 50],
];

// A dry heel knock or a harder two-part break, with the same low pressure wave.
function contact(crack) {
  return [
    [
      'heel',
      0,
      0,
      158,
      crack ? 1.66 : 1.26,
      crack ? 0.46 : 0.77,
      0,
      -0.15,
      0.8,
      45,
    ],
    [
      'mallet',
      0,
      53,
      110,
      crack ? 1.28 : 0.94,
      crack ? 2.4 : 1.92,
      0,
      0,
      0.3,
      215,
    ],
    [
      'crack',
      0,
      101,
      116,
      crack ? 0.93 : 1.23,
      crack ? 2.2 : 1.42,
      0,
      0,
      0.4,
      177,
    ],
    ...(crack ? [['crack', 29, 398, 51, 0.85, 1.39, 0.22, 0.11, 1, 266]] : []),
    ['sledge', 0.5, 0, 154, crack ? 1.28 : 1.07, 0.83, 0, -0.32, 1.8, 61],
    ['pressure', 4, 0, 225, crack ? 1.72 : 1.48, 0.84, 0, -0.55, 5, 50],
  ];
}

// A short pitched body puts the whump in the phone's passband.
function splash(crack) {
  return [
    ['gulp', 0, 0, 82, crack ? 1.42 : 1.24, 0.73, 0, -0.63, 0.55, 158],
    ['paste', 0, 62, 112, crack ? 0.87 : 0.71, 0.89, 0, -0.09, 0.66, 310],
    ['tsunami', 1, 8, 70, 0.95, 1.12, 0, 0.15, 0.52, 270],
    ['shovel', 16, 0, 95, 2.21, 0.48, 0, -0.56, 1.2, 85],
    ['paste', 7, 0, 310, crack ? 1.43 : 1.13, 0.78, 0, 0.09, 0.8, 110],
    ['burst', 22, 43, 235, crack ? 1.38 : 1.16, 0.58, 0, -0.23, 2, 150],
    ['sludge', 13, 0, 197, 1.15, 0.68, -0.69, -0.27, 1, 210],
    ['sludge', 25, 6, 185, 0.82, 0.68, 0.69, -0.33, 2, 235],
    // The first sheet of water stays central. The outer spray unfolds
    // as the held pose releases 100 ms later, followed by two drips.
    ['tsunami', 28, 0, 369, crack ? 1.6 : 1.23, 0.61, 0, -0.12, 2, 158],
    ['tsunami', 54, 58, 388, 0.92, 0.56, -0.96, 0.02, 4, 184],
    ['tsunami', 70, 15, 372, 1.13, 0.52, 0.96, 0.04, 3, 172],
    ['suck', 108, 261, 161, crack ? 1.84 : 1.5, 0.27, -0.59, 0.25, 13, 214],
    ['gulp', 175, 0, 86, crack ? 2.68 : 1.8, 0.52, 0.16, 0.47, 1, 138],
    [
      'gulp',
      crack ? 243 : 267,
      0,
      74,
      crack ? 1.76 : 2.77,
      0.33,
      -0.4,
      -0.05,
      0.4,
      150,
    ],
    ['tsunami', 289, 325, 140, 1.33, 0.18, 0.8, 0.42, 0.6, 340],
  ];
}

function file(name) {
  if (name === 'wind') return 'assets/audio/mobile/wind.mp3';
  const take = recordings.find((r) => r.id === 'sole-' + name);
  if (!take) throw Error('Missing boot layer ' + name);
  return take.originalPath;
}

function stem(name, speed, hz) {
  const path = file(name);
  const top = Math.round(Math.min(8260, 9100 / speed));
  const key = path + '/' + top + '/' + hz;
  if (!cache.has(key))
    cache.set(
      key,
      pcm(path, 'highpass=f=' + hz + ',lowpass=f=' + top + ',lowpass=f=' + top),
    );
  return cache.get(key);
}
function dub(
  target,
  [
    name,
    at,
    start,
    duration,
    speed,
    level,
    pan = 0,
    bend = 0,
    attack = 1,
    hz = 80,
  ],
) {
  const src = stem(name, speed + Math.max(0, bend), hz);
  const n = ms(duration),
    offset = ms(at),
    layer = new Float32Array(n);
  let t = ms(start);
  for (let i = 0; i < n && t < src.length - 1; i++) {
    const j = Math.floor(t);
    const taper = Math.min(
      1,
      i / ms(attack),
      (n - 1 - i) / Math.min(n / 3, ms(35)),
    );
    layer[i] = (src[j] + (src[j + 1] - src[j]) * (t - j)) * taper;
    t += speed + (bend * i) / n;
  }
  const amp = level / Math.max(...layer.map(Math.abs));
  if (!Number.isFinite(amp) || 2 * (offset + n) > target.length)
    throw Error('Invalid boot layer ' + name);
  for (let i = 0; i < n; i++) {
    const lane = (offset + i) * 2,
      v = layer[i] * amp;
    target[lane] += v * Math.min(1, 1 - pan);
    target[lane + 1] += v * Math.min(1, 1 + pan);
  }
}

function verifySources(layers) {
  for (const take of recordings) {
    if (!take.sha256 || !layers.has(take.originalPath)) continue;
    const hash = createHash('sha256')
      .update(readFileSync(take.originalPath))
      .digest('hex');
    if (hash !== take.sha256) throw Error('Changed recording ' + take.id);
  }
}

// Interleaved stereo. The same neutral air precedes either foot so
// a launch guest never demands another dedicated whoosh download.
export function shoePrint(name) {
  const frames = 31;
  const split = samples(SOLE_OFFSET) * 2;
  const mix = new Float32Array(2 * 576 * frames);
  const air = mix.subarray(0, split);
  const hit = mix.subarray(split);
  const crack = name === 'crack';
  const recipe = [...contact(crack), ...splash(crack)];
  const layers = new Set([...rush, ...recipe].map(([key]) => file(key)));
  verifySources(layers);
  for (const x of rush) dub(air, x);
  for (const x of recipe) dub(hit, x);
  for (let i = 0; i < mix.length; i++) {
    const ceiling = i < split ? 0.39 : 0.445;
    mix[i] = Math.tanh(mix[i] * (i < split ? 1.41 : 1.37)) * ceiling;
  }
  const original = recordings.find((t) => t.id === 'sole-' + name);
  layers.delete(original.originalPath);
  const take = {
    ...original,
    originalDuration: fixed(pcm(original.originalPath).length / rate),
  };
  return printShoe(take, mix, [...layers], SOLE_OFFSET);
}
