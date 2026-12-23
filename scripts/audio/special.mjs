// FFMPEG=... node scripts/audio/special.mjs
// Mix only at authoring time. A cue is decoded whole on the phone.
import { readFileSync, readdirSync } from 'node:fs';
import ledger from '../../public/audio/manifest.json' with { type: 'json' };
import shoes from '../../assets/audio/footsteps/prints.json' with { type: 'json' };
import performances from '../../assets/audio/special/recordings.json' with { type: 'json' };
import {
  fixed,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';
import { accents } from './score-special.mjs';

const pages = 'assets/source-art/special/rigs/';
const actions = Object.assign(
  {},
  ...readdirSync(pages)
    .filter((p) => p.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(pages + file)).marks),
);
const prepared = new Map();
const measure = (ms) => samples(ms * 0.001);

function clean(path) {
  const cached = prepared.get(path);
  if (cached) return cached;
  const raw = pcm(path, 'highpass=f=77,lowpass=f=8070');
  let peak = 0;
  for (const sample of raw) peak = Math.max(peak, Math.abs(sample));
  const audible = (n) => Math.abs(n) > peak * 0.033;
  const start = Math.max(0, raw.findIndex(audible) - measure(7));
  const end = Math.min(raw.length, raw.findLastIndex(audible) + measure(37));
  const data = raw.slice(start, end);
  const rms = Math.sqrt(data.reduce((n, s) => n + s * s, 0) / data.length);
  const level = Math.min(2.45 / peak, 0.29 / rms);
  for (let i = 0; i < data.length; i++) data[i] *= Math.min(1, i / 21) * level;
  const result = {
    data,
    start: fixed(start / rate),
    duration: fixed(raw.length / rate),
  };
  prepared.set(path, result);
  return result;
}

// The launch, flight or landing sound makes room just before the late gag.
// Keep each transient attached to the deforming actor, including a 1/120 s
// snap. A curved envelope avoids clicks when a take ends on a plosive.
function layer(mix, source, beat) {
  const { at, pitch, length, gain } = beat;
  const n = Math.min(measure(length), Math.floor((source.length - 1) / pitch));
  const fade = Math.min(measure(39), n * 0.37);
  for (let i = 0, j = measure(at); i < n && j < mix.length; i++, j++) {
    const q = i * pitch;
    const k = Math.floor(q);
    const sample = source[k] + (source[k + 1] - source[k]) * (q - k);
    const edge = Math.min(1, (n - i - 1) / fade, i / 22);
    mix[j] += gain * sample * edge * edge;
  }
}

function addDetails(mix, base, cue) {
  const takes = [];
  for (const event of accents(cue)) {
    const take =
      event.name === 'self'
        ? undefined
        : ledger.artifacts.find((x) => x.id === event.name);
    if (event.name !== 'self' && !take?.mix?.source)
      throw Error('Missing recording ' + event.name);
    const source = take ? clean(take.mix.source).data : base;
    layer(mix, source, event);
    if (take) takes.push({ originalPath: take.mix.source });
  }
  return takes;
}

// Even out a quiet sound and a loud attack without making a very short
// paper click as loud as a sustained air horn.
function balance(mix) {
  const power = mix.reduce((sum, n) => sum + n * n, 0) / mix.length;
  const drive = Math.min(2.7, Math.max(0.79, 0.26 / Math.sqrt(power)));
  for (let i = 0; i < mix.length; i++) mix[i] *= drive;
}

function lowPass(track, hz) {
  const step = 1 - Math.exp((-2 * Math.PI * hz) / rate);
  let low = 0;
  return track.map((v) => (low += step * (v - low)));
}

// A big bass thump can disappear on a phone. Listen for the loudest
// 40 ms near each Spine mark, allowing for the take's own short windup.
function loudest(track, mark) {
  const width = measure(40);
  let best = 0;
  for (let i = 0; i <= 100; i += 4) {
    const start = measure(mark + i);
    let power = 0;
    for (let j = start; j < start + width; j++) power += track[j] ** 2;
    best = Math.max(best, power);
  }
  return Math.sqrt(best / width);
}

// Split the soft-clipped take at 320 Hz. Running the bass filter in
// both directions keeps the upper harmonics in phase with the attack.
// Mix those back only near quiet accents, keeping the breath before the
// punchline, the bass and the tail at their original levels.
function detail(mix, marks) {
  const take = mix.map((v) => Math.tanh(v * 1.32));
  const bass = lowPass(lowPass(take, 320).reverse(), 320).reverse();
  const presence = take.map((v, i) => v - bass[i]);
  let changed = false;
  for (const at of marks) {
    const rms = loudest(presence, at);
    if (rms >= 0.245) continue;
    const lift = Math.min(14, (0.245 / rms) ** 1.4 - 1);
    for (let i = Math.max(0, measure(at - 13)); i < measure(at + 170); i++) {
      const t = (i * 1000) / rate - at;
      const q = Math.min(1, (t + 13) / 16, (170 - t) / 70);
      mix[i] += presence[i] * lift * q * q * (3 - 2 * q);
    }
    changed = true;
  }
  return changed;
}

function master(take) {
  const cue = actions[take.id];
  const clip = clean(take.originalPath);
  const span = Math.max(
    cue.kick + 243,
    Math.min((1000 * clip.data.length) / rate, cue.end),
  );
  // Keep LAME's silent padding out of the measured track.
  const mix = new Float32Array(576 * Math.ceil(measure(span) / 576));
  const length = Math.min(mix.length, clip.data.length);
  for (let i = 0; i < length; i++) {
    const until = cue.kick - (i * 1000) / rate;
    const hush = Math.min(
      1,
      Math.max(0, Math.min((until - 3) / 38, (114 - until) / 26)),
    );
    const release = Math.min(1, (length - 1 - i) / measure(31));
    mix[i] = clip.data[i] * release * (1 - 0.89 * hush);
  }
  const support = addDetails(mix, clip.data, cue);
  balance(mix);
  const marks = [cue.hit, cue.kick];
  const lifted = detail(mix, marks);
  const item = printMono(
    { ...take, originalDuration: clip.duration },
    mix,
    'scripts/audio/special.mjs',
    support,
    0.345,
  );
  item.normalization =
    'Transient trim, 77 Hz–8.07 kHz band, two Spine cues, anticipatory dip, soft limiting and 38 ms release.';
  if (lifted) item.normalization += ' Midrange lift on quiet Spine accents.';
  const phone = pcm(item.path, 'highpass=f=320,lowpass=f=6800');
  for (const mark of marks) {
    if (!(loudest(phone, mark) >= 0.065))
      throw Error('Weak phone accent in ' + item.id + ' at ' + mark + ' ms');
  }
  item.mix.offset = clip.start;
  item.mix.hit = cue.hit;
  item.mix.kick = cue.kick;
  return item;
}

const score = performances.map(master);
writePrints([...shoes, ...score]);
console.table(
  score.map(({ id, duration, peakDBFS, meanDBFS, bytes }) => ({
    id,
    duration,
    peakDBFS,
    meanDBFS,
    bytes,
  })),
);
