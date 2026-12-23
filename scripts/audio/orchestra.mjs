// FFMPEG=... node scripts/audio/orchestra.mjs
// Authoring only. Keep the six pairs of instruments in the lazy score chunk.
// No decoder, fetch or Web Audio voice is needed to hit them on the beat.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import originals from '../../assets/audio/percussion/recordings.json' with { type: 'json' };
import solos from '../../assets/audio/soloists/recordings.json' with { type: 'json' };

// Isolate the transient, keep its pitched tail and discard room tone.
// [in, out, high-pass, low-pass, release], in seconds and Hz.
const cuts = {
  morgue: [0, 0.267, 168, 5900, 0.061],
  flume: [0, 0.226, 100, 6900, 0.024],
  aviary: [0, 0.208, 298, 3870, 0.047],
  crypt: [0.134, 0.295, 48, 6080, 0.043],
  noon: [0.003, 0.151, 262, 7040, 0.036],
  nebula: [0, 0.185, 96, 6100, 0.037],
};
// Start, end, filter edges, measured pitch in Hz and whole cycles to
// sustain. The octave of a generated take often differs from the brief.
const pitches = {
  musicalSaw: [0.083, 0.232, 198, 6400, 1328, 76],
  waterDrum: [0, 0.187, 96, 4210, 356.4, 21],
  piccolo: [0.018, 0.171, 660, 6570, 1750, 113],
  oud: [0, 0.195, 81, 2180, 222.5, 13],
  harmonica: [0.148, 0.363, 165, 3800, 440.5, 34],
  pulse: [0.018, 0.148, 160, 3520, 395, 15],
};
const rate = 16000;
function take({ originalPath, sha256 }, [start, end, high, low]) {
  if (
    createHash('sha256').update(readFileSync(originalPath)).digest('hex') !==
    sha256
  )
    throw Error('Unexpected recording ' + originalPath);
  const raw = execFileSync(process.env.FFMPEG ?? 'ffmpeg', [
    '-v',
    'error',
    '-i',
    originalPath,
    '-af',
    'highpass=f=' +
      high +
      ',lowpass=f=' +
      low +
      ',atrim=start=' +
      start +
      ':end=' +
      end,
    '-ac',
    '1',
    '-ar',
    String(rate),
    '-f',
    'f32le',
    '-',
  ]);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
}
function compact(signal) {
  const peak = Math.max(...signal.map(Math.abs));
  if (peak < 0.001) throw new Error('Silent instrument');
  // Logarithmic 8-bit PCM gives soft rattles more steps than linear PCM.
  const packed = Buffer.from(
    signal.map((sample) => {
      const level = Math.log1p((255 * Math.abs(sample)) / peak) / Math.log(256);
      return 128 + Math.sign(sample) * Math.round(127 * level);
    }),
  );
  return packed.toString('base64');
}
function drum(recording) {
  const cut = cuts[recording.world];
  const signal = take(recording, cut);
  const release = cut[4] * rate;
  for (let i = 0; i < signal.length; i++)
    signal[i] *= Math.min(1, i / 12, (signal.length - i - 1) / release);
  return [recording.world, compact(signal)];
}

function solo(recording) {
  const plan = pitches[recording.id];
  const signal = take(recording, plan);
  const [, , , , hz, cycles] = plan;
  const loop = Math.round((cycles * rate) / hz);
  const cross = Math.round(0.022 * rate);
  if (cross + loop > signal.length) throw Error('Insufficient sustain');
  for (let i = signal.length - cross; i < signal.length; i++) {
    const amount = (i + cross + 1 - signal.length) / cross;
    signal[i] += amount * (signal[i - loop] - signal[i]);
  }
  return [recording.id, { hz, loop, audio: compact(signal) }];
}

function save(name, records) {
  const packed = JSON.stringify(Object.fromEntries(records), null, 2) + '\n';
  writeFileSync('lib/game/audio/orchestra/' + name + '.json', packed);
  console.log(name, packed.length, 'bytes before compression.');
}
save('percussion', originals.map(drum));
save('soloists', solos.map(solo));
