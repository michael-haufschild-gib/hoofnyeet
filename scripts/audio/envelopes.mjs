// FFMPEG=... node scripts/audio/envelopes.mjs
// Analyse the actual released mixes once. No runtime Web Audio analyser or
// extra sample load. Scrubbing and muted games keep the same choreography.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { singers } from './pit.mjs';

const root = resolve(import.meta.dirname, '../..');
const frame = 882; // one animation tick at 25 Hz in the 22.05 kHz masters
function band(id, frequency) {
  const samples = execFileSync(process.env.FFMPEG ?? 'ffmpeg', [
    '-v',
    'error',
    '-i',
    resolve(root, 'public/audio/' + id + '.mp3'),
    '-af',
    'bandpass=f=' + frequency + ':width_type=o:width=1.13',
    '-ar',
    '22050',
    '-ac',
    '1',
    '-f',
    's16le',
    '-',
  ]);
  const lines = [];
  for (let i = 0; i < samples.length; i += frame * 2) {
    const end = Math.min(i + frame * 2, samples.length);
    let total = 0;
    for (let offset = i; offset < end; offset += 2)
      total += samples.readInt16LE(offset) ** 2;
    lines.push(Math.sqrt(total / frame));
  }
  const peak = Math.max(1, ...lines);
  return lines
    .map((v) => Math.round(35 * (v / peak) ** 0.64).toString(36))
    .join('');
}

const score = {};
for (const id of Object.keys(singers)) {
  const tones =
    id === 'barbershop' || id === 'shave' ? [157, 284, 472, 912] : [376];
  score[id] = tones.map((hz) => band(id, hz));
}
writeFileSync(
  resolve(root, 'lib/game/effects/riot/vowels.json'),
  JSON.stringify(score, null, 2) + '\n',
);
