// FFMPEG=... node scripts/audio/ambulance.mjs
// Three independent cues, one transfer. Silent guards keep the axle
// transient out of the siren even on decoders that retain MP3 padding.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import takes from '../../assets/audio/ambulance/recordings.json' with { type: 'json' };
import { ROAD_CUTS } from '../../lib/game/audio/mix/road.ts';
import {
  fixed,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';

const ms = (n) => samples(n / 1000);
const track = new Float32Array(
  samples(ROAD_CUTS.rear.skip + ROAD_CUTS.rear.seconds),
);
const layers = new Set();

// Source, onset and trim in ms, duration in ms, speed, bend, weight.
const front = [
  ['ambulance/road-axle', 0, 18, 135, 1.29, -0.38, 1.13],
  ['footsteps/sole-paste', 0, 60, 110, 1.27, -0.24, 0.81],
  ['wipeouts/wipeout-squeeze', 6, 223, 146, 1.65, -0.93, 0.67],
];
const rear = [
  ['ambulance/road-axle', 0, 18, 160, 1.05, -0.26, 1.31],
  ['footsteps/sole-paste', 0, 42, 101, 1.74, 0.13, 0.66],
  ['footsteps/sole-suck', 4, 283, 155, 1.24, 0.66, 0.84],
  ['ruptures/rupture-sling', 23, 0, 210, 1.14, 0.51, 0.89],
];

function dub(beat, [name, at, trim, duration, pitch, bend, weight]) {
  const path = 'assets/audio/' + name + '.mp3';
  layers.add(path);
  const top = Math.floor(8110 / Math.max(1, pitch, pitch + bend));
  const src = pcm(path, 'highpass=f=74,lowpass=f=' + top + ',lowpass=f=' + top);
  const cut = ROAD_CUTS[beat];
  const into = samples(cut.skip) + ms(at);
  const part = new Float32Array(ms(duration));
  let cursor = ms(trim);
  for (let i = 0; i < part.length; i++) {
    const j = Math.floor(cursor);
    const envelope = Math.min(1, i / ms(0.8), (part.length - 1 - i) / ms(22));
    part[i] = envelope * (src[j] + (src[j + 1] - src[j]) * (cursor - j));
    cursor += pitch + (bend * i) / part.length;
  }
  const amp = weight / Math.max(...part.map(Math.abs));
  if (
    !Number.isFinite(amp) ||
    into + part.length > samples(cut.skip + cut.seconds)
  )
    throw Error('Bad road layer ' + name);
  for (let i = 0; i < part.length; i++) {
    // Approach from a distance. The siren has to read on the very
    // shortest drive, then leave space for the singer on a long one.
    const approach =
      beat === 'chase' ? 0.44 + 0.56 * Math.min(1, i / ms(690)) : 1;
    track[into + i] += part[i] * amp * approach;
  }
}

for (const take of takes) {
  const hash = createHash('sha256')
    .update(readFileSync(take.originalPath))
    .digest('hex');
  if (hash !== take.sha256) throw Error('Changed recording ' + take.id);
}
dub('chase', ['ambulance/road-yelp', 0, 0, 1616, 0.78, 0.25, 0.318]);
for (const layer of front) dub('front', layer);
for (const layer of rear) dub('rear', layer);

const { sha256: _hash, receipt: _receipt, ...siren } = takes[0];
layers.delete(siren.originalPath);
const master = printMono(
  {
    ...siren,
    id: 'ambulance',
    originalDuration: fixed(pcm(siren.originalPath).length / rate),
  },
  track,
  'scripts/audio/ambulance.mjs',
  Array.from(layers, (originalPath) => ({ originalPath })),
  0.452,
);
master.mix.cuts = ROAD_CUTS;
master.normalization =
  'Mono, independent wail, concertina crush and rubber slingshot. Gapless offsets in seconds.';
if (master.bytes > 14 * 1024) throw Error('Oversize ambulance');
const out = pcm(master.path);
for (const [beat, cut] of Object.entries(ROAD_CUTS)) {
  const start = samples(cut.skip);
  const peak = Math.max(...out.slice(start, start + ms(12)).map(Math.abs));
  if (peak < (beat === 'chase' ? 0.028 : 0.31))
    throw Error('Lost attack ' + beat + ' ' + peak);
  if (
    start &&
    out.slice(start - ms(26), start - ms(6)).some((v) => Math.abs(v) > 0.002)
  )
    throw Error('Cue bleed at ' + beat);
}
writePrints([master]);
console.log(master.bytes, master.peakDBFS, master.meanDBFS);
