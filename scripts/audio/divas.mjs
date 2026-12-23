// Master what the soloists behind the wreck sing, and measure their mouths.
// Usage: node scripts/audio/divas.mjs
// The takes were made with the ElevenLabs CLI: `music compose` for the songs,
// `text-to-speech convert` for the candidate, `text-to-sound-effects` for
// the goat. Every first line ends with a guest flying into the open mouth.
import { writeFileSync } from 'node:fs';
import {
  fixed,
  mouth,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';

const booth = 'assets/audio/divas/';
const speech = 'eleven_v3';
/** Parts of the recording in seconds, its tempo, and the end of the note. */
const takes = {
  'tenor-1': { cuts: [[0, 1.75]], swallow: 1.15 },
  'tenor-2': { cuts: [[0, 2.98]] },
  'cow-1': { cuts: [[0.05, 1.7]], swallow: 1.15 },
  'cow-2': { cuts: [[0.28, 3.45]], tempo: 1.08 },
  'baby-1': {
    cuts: [
      [0.04, 0.58],
      [1.12, 2.3],
    ],
    swallow: 1.25,
  },
  'baby-2': { cuts: [[0.05, 2.95]] },
  'trout-1': { cuts: [[0, 1.7]], swallow: 1.15 },
  'trout-2': { cuts: [[0.12, 3.2]], tempo: 1.1 },
  'goat-1': { cuts: [[0.05, 1.7]], swallow: 1.15 },
  'goat-2': { cuts: [[0.1, 1.85]], model: 'eleven_text_to_sound_v2' },
  'trampoline-1': {
    cuts: [[0.25, 2.1]],
    tempo: 1.22,
    swallow: 1.2,
    model: speech,
  },
  'trampoline-2': { cuts: [[0.05, 2.4]], model: speech },
  'pilot-1': {
    cuts: [[0.2, 2.08]],
    tempo: 1.2,
    swallow: 1.3,
    model: speech,
  },
  'pilot-2': {
    cuts: [
      [0.1, 1.62],
      [2.3, 3.28],
    ],
    model: speech,
  },
};

function splice(file, cuts, tempo = 1) {
  const raw = pcm(file, `highpass=f=60,atempo=${tempo}`);
  const parts = cuts.map(([from, to]) => {
    const part = raw.slice(samples(from / tempo), samples(to / tempo));
    const edge = samples(0.012);
    for (let i = 0; i < edge; i++) {
      part[i] *= i / edge;
      part[part.length - 1 - i] *= i / edge;
    }
    return part;
  });
  const take = new Float32Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    take.set(part, at);
    at += part.length;
  }
  return take;
}

/** With somebody in the mouth the rest of the note comes through the cheeks. */
function gag(take, swallow) {
  const from = samples(swallow);
  const fall = 1 - Math.exp((-2 * Math.PI * 330) / rate);
  const poles = [0, 0, 0];
  for (let i = 0; i < take.length; i++) {
    let dull = take[i];
    for (let k = 0; k < poles.length; k++)
      dull = poles[k] += (dull - poles[k]) * fall;
    const shut = Math.min(1, Math.max(0, (i - from) / samples(0.035)));
    const left = Math.max(0, 1 - (i - from) / samples(0.48));
    take[i] = take[i] * (1 - shut) + dull * 1.7 * shut * left;
  }
  return take.slice(0, from + samples(0.48));
}

const prints = [];
const score = {};
for (const [name, spec] of Object.entries(takes)) {
  const { cuts, tempo, swallow, model = 'music_v2_5' } = spec;
  const originalPath = booth + name + '.mp3';
  const spliced = splice(originalPath, cuts, tempo);
  const take = swallow ? gag(spliced, swallow) : spliced;
  const id = 'solo-' + name;
  score[id] = { swallow, mouth: mouth(take, swallow) };
  prints.push(
    printMono(
      {
        id,
        model,
        generator: 'ElevenLabs',
        generatedAt: '2026-12-22',
        originalPath,
        originalDuration: fixed(pcm(originalPath).length / rate),
      },
      take,
      'scripts/audio/divas.mjs',
    ),
  );
}
writePrints(prints);
writeFileSync(
  'lib/game/acts/soloists.json',
  JSON.stringify(score, null, 2) + '\n',
);
for (const { id, duration, bytes } of prints) console.log(id, duration, bytes);
