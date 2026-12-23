// FFMPEG=/path/to/ffmpeg node scripts/audio/wipeouts.mjs
// The phone gets one body gag, one reveal and the two possible responses to it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { answerScore } from './retorts.mjs';
import { ruptureScore } from './ruptures.mjs';
import ruptures from '../../assets/audio/ruptures/recordings.json' with { type: 'json' };
import retorts from '../../assets/audio/retorts/recordings.json' with { type: 'json' };
import takes from '../../assets/audio/wipeouts/recordings.json' with { type: 'json' };
import {
  fixed,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';

const kick = 220;
// [recording, start ms, level, tape speed, length ms, optional skip ms, speed change]
// '*' is that injury's original ElevenLabs performance. The layers are cuts
// from the other dry ElevenLabs sessions, before the in-game masters.
const score = {
  squeeze: [
    ['pit/gut-bomb', 0, 0.9, 1.21, 162],
    ['mobile/wringer', 4, 0.44, 1.55, 168, 93],
    ['pit/glue-pop', kick, 0.43, 1.23, 115],
    ['*', kick, 1.05, 1.44, 347, 0, -0.39],
  ],
  peeper: [
    ['mobile/blood-bag', 0, 0.68, 0.93, 117],
    ['footsteps/sole-suck', 0, 0.94, 1.37, 195, 186, 0.14],
    ['*', kick, 1.06, 0.79, 309, 0, 0.38],
    ['footsteps/sole-burst', kick, 0.59, 1.25, 203],
    ['*', 425, 0.27, 1.7, 128],
  ],
  pilot: [
    ['footsteps/sole-sludge', 0, 0.8, 1.28, 154],
    ['*', 0, 1.05, 1.05, 201, 8, 0.45],
    ['pit/glue-pop', kick, 0.45, 1.4, 111],
    ['footsteps/sole-honk', kick, 1.03, 1.17, 291],
  ],
  tongue: [
    ['footsteps/sole-snap', 0, 0.77, 0.78, 100],
    ['*', 0, 1.04, 1.68, 210, 29, 0.35],
    ['pit/meat-slap', kick, 0.94, 1.06, 181],
    ['pit/gut-spray', kick, 0.92, 1.14, 299, 165, -0.24],
    ['*', 351, 0.58, 1.24, 192, 188],
  ],
  links: [
    ['pit/gut-spray', 0, 0.53, 1.55, 158, 200],
    ['*', 0, 1.05, 0.77, 109],
    ['*', 96, 1, 0.94, 100],
    ['*', kick, 1.17, 1.14, 113],
    ['pit/sausage-march', kick, 0.48, 1.03, 139],
    ['*', 311, 1.06, 1.4, 103],
    ['*', 389, 0.94, 1.74, 106],
    ['pit/glue-pop', 462, 0.67, 0.78, 104],
  ],
  escape: [
    ['pit/gut-bomb', 0, 0.81, 1.05, 154],
    ['pit/mule-bell', 0, 0.53, 1.51, 198],
    ['*', kick, 1.03, 1.21, 188, 13, 0.79],
    ['footsteps/sole-heel', kick, 0.66, 1.47, 83],
    ['fury/lid-knock', 334, 0.89, 1.25, 70],
    ['fury/lid-knock', 411, 0.85, 1.54, 63],
    ['fury/lid-knock', 479, 0.76, 1.82, 72],
  ],
  allergy: [
    ['footsteps/sole-burst', 0, 0.89, 1.24, 184, 26],
    ['footsteps/sole-fly', 7, 0.49, 1.69, 178, 63, -0.28],
    ['pit/glue-pop', kick, 0.75, 0.81, 137],
    ['*', kick, 1.04, 1.26, 352, 0, 0.67],
  ],
  roast: [
    ['fury/pan-seared', 0, 0.82, 1.12, 140],
    ['*', 0, 0.96, 0.94, 324, 0, 0.24],
    ['pit/boot-cluck', kick, 0.96, 0.89, 324, 0, 0.19],
    ['footsteps/sole-sludge', kick, 0.55, 1.47, 159],
  ],
  dice: [
    ['pit/meat-slap', 0, 0.61, 1.37, 116],
    ['*', 0, 1.01, 1.14, 195, 0, 0.24],
    ['*', kick, 1.04, 0.78, 332],
    ['fury/crack-apart', kick, 0.83, 0.82, 199, 183],
    ['footsteps/sole-sludge', 408, 0.7, 1.43, 154],
  ],
  bloom: [
    ['mobile/bouquet-chomp', 0, 0.85, 1.23, 175],
    ['pit/glue-pop', 0, 0.7, 0.89, 114],
    ['footsteps/sole-burst', kick, 0.83, 1.52, 193],
    ['*', kick, 0.81, 0.91, 211, 0, 0.39],
    ['*', 366, 0.67, 1.31, 192, 0, 0.51],
  ],
  twins: [
    ['pit/gut-bomb', 0, 0.95, 1.29, 182],
    ['*', 0, 0.86, 0.86, 192, 45, -0.16],
    ['footsteps/sole-snap', kick, 0.73, 1.1, 116],
    ['*', kick, 0.9, 1.41, 310, 0, -0.23],
  ],
  pinata: [
    ['pit/donkey-punch', 0, 0.82, 0.93, 170],
    ['mobile/receipt-rip', 0, 0.76, 1.62, 188, 953],
    ['*', kick, 1.01, 0.75, 283, 0, 0.21],
    ['footsteps/sole-burst', kick, 0.83, 1.25, 229],
    ['*', 354, 0.74, 1.26, 180],
    ['mobile/tooth-plink', 416, 0.41, 1.49, 149],
  ],
  chomper: [
    ['fury/jaw-snap', 0, 0.91, 1.04, 179],
    ['mobile/blood-bag', 0, 0.51, 0.74, 139],
    ['*', kick, 1.08, 1.03, 350, 0, 0.45],
    ['mobile/trap-jaw', kick, 0.61, 0.76, 243, 15],
    ['mobile/tooth-plink', 466, 0.42, 1.23, 103],
  ],
  burger: [
    ['pit/meat-slap', 0, 0.87, 0.83, 71],
    ['footsteps/sole-sludge', 76, 0.89, 1.19, 65],
    ['pit/meat-slap', 147, 0.79, 1.51, 59],
    ['pit/glue-pop', kick, 0.51, 1.39, 91],
    ['*', kick, 0.94, 1.06, 352],
  ],
  ghost: [
    ['pit/planet-fart', 0, 0.95, 1.58, 207, 0, -0.5],
    ['pit/glue-pop', kick, 0.66, 0.76, 182],
    ['*', kick, 0.86, 1.09, 351, 0, 0.92],
    ['*', 274, 0.51, 0.88, 276, 0, 0.88],
  ],
};

const ms = (n) => samples(n * 0.001);
const rms = (data) =>
  Math.sqrt(data.reduce((sum, s) => sum + s * s, 0) / data.length);
const cache = new Map();
function clean(path, speed) {
  // Leave space below Nyquist for every upward pitch bend.
  const cutoff = Math.min(7680, Math.floor(9350 / speed));
  const key = path + cutoff;
  if (cache.has(key)) return cache.get(key);
  const raw = pcm(path, 'highpass=f=82,lowpass=f=' + cutoff);
  let peak = 0;
  for (const n of raw) peak = Math.max(peak, Math.abs(n));
  const transient = path.includes('/retorts/') ? 0.238 : 0.058;
  const start = Math.max(
    0,
    raw.findIndex((n) => Math.abs(n) > peak * transient) - ms(1),
  );
  const clip = {
    data: raw.subarray(start),
    duration: fixed(raw.length / rate),
    offset: fixed(start / rate),
  };
  cache.set(key, clip);
  return clip;
}

// A continuous speed slide keeps the rising and falling calls intact.
function dub(mix, source, [, time, gain, speed, length, skip = 0, bend = 0]) {
  const into = ms(time);
  const part = new Float32Array(Math.min(mix.length - into, ms(length)));
  let n = 0;
  let pos = ms(skip);
  while (n < part.length && pos < source.length - 1) {
    const k = Math.floor(pos);
    part[n] = source[k] + (source[k + 1] - source[k]) * (pos - k);
    pos += speed + (bend * n) / part.length;
    n++;
  }
  const level = rms(part.subarray(0, n));
  if (!(level > 0)) throw Error('Missing layer at ' + time);
  const scale =
    gain * Math.min(0.26 / level, 1.95 / Math.max(...part.map(Math.abs)));
  const fade = Math.min(ms(22), n * 0.26);
  for (let i = 0; i < n; i++) {
    const edge = Math.min(1, i / ms(0.95), (n - i - 1) / fade);
    mix[into + i] += part[i] * edge * edge * scale;
  }
}

function musicFor(id) {
  const cut = ruptureScore(id);
  if (cut) return cut;
  const answer = answerScore(id);
  if (answer) return { parts: answer, frames: 16, hit: answer[1][1] };
  return { parts: score[id.slice('wipeout-'.length)], frames: 22, hit: kick };
}

function arrange(take) {
  const { parts, frames, hit } = musicFor(take.id);
  // Limit each take to 22 MPEG-2 frames to stay under 650 ms on older decoders.
  const mix = new Float32Array(frames * 576);
  const layers = new Set();
  let clip;
  for (const part of parts) {
    const path =
      part[0] === '*' ? take.originalPath : 'assets/audio/' + part[0] + '.mp3';
    const source = clean(path, part[3] + Math.max(0, part[6] ?? 0));
    if (path !== take.originalPath) layers.add(path);
    else clip ??= source;
    dub(mix, source.data, part);
  }
  if (!clip) throw Error('Missing performance ' + take.id);
  return { mix, clip, layers, hit };
}

function master({ sha256, receipt: _receipt, ...take }) {
  const bytes = readFileSync(take.originalPath);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256)
    throw Error('Take changed ' + take.id);
  const { mix, clip, layers, hit } = arrange(take);
  const drive = 0.224 / rms(mix);
  const item = printMono(
    { ...take, originalDuration: clip.duration },
    mix.map((v) => v * drive),
    'scripts/audio/wipeouts.mjs',
    Array.from(layers, (originalPath) => ({ originalPath })),
    // Leave headroom for the sharp plastic click after device resampling.
    take.id === 'recoil-dice' ? 0.362 : 0.437,
  );
  item.normalization =
    'Attack trim, 82 Hz high pass, speed-dependent low pass, tape slides, soft limiting and 38 ms release.';
  item.mix.offset = clip.offset;
  item.mix.hit = 0;
  item.mix.kick = hit;
  const decoded = pcm(item.path);
  for (const t of [0, hit]) {
    if (!(rms(decoded.subarray(ms(t), ms(t + 18))) > 0.02))
      throw Error('Lost attack at ' + t + ' ms in ' + take.id);
  }
  if (item.bytes > 4096) throw Error('Oversize master ' + item.id);
  return item;
}

const prints = [...takes, ...retorts, ...ruptures].map(master);
writePrints(prints);
console.table(
  prints.map(({ id, duration, peakDBFS, meanDBFS, bytes }) => ({
    id,
    duration,
    peakDBFS,
    meanDBFS,
    bytes,
  })),
);
