// FFMPEG=... node scripts/audio/print.mjs [audition directory]
// Authoring only. Production ships stand-alone mixes, never the raw sources.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chairs, singers, squash } from './pit.mjs';

const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const root = resolve(import.meta.dirname, '../..');
const output = resolve(process.argv[2] ?? resolve(root, 'public/audio'));
const manifest = resolve(root, 'public/audio/manifest.json');
const data = JSON.parse(readFileSync(manifest, 'utf8'));
const dir = 'assets/audio/pit/';
const newTake = JSON.parse(
  readFileSync(resolve(root, dir + 'custard-boot.json'), 'utf8'),
);
const rate = 22050;
mkdirSync(output, { recursive: true });

function render(args, input) {
  return execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { input });
}

function decode(file, filter = 'anull') {
  const raw = render([
    '-i',
    file,
    '-af',
    filter,
    '-ar',
    String(rate),
    '-ac',
    '1',
    '-f',
    'f32le',
    '-',
  ]);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

function meter(buffer) {
  let sum = 0,
    peak = 0;
  for (const s of buffer) {
    peak = Math.max(peak, Math.abs(s));
    sum += s * s;
  }
  return { peak, rms: Math.sqrt(sum / buffer.length) };
}

const db = (level) => Math.round(Math.log10(level) * 200) / 10;

function filter(pitch, cutoff) {
  const detune = 'asetrate=' + Math.round(pitch * 44100);
  const time = pitch < 0.93 ? ',atempo=' + (1 / pitch).toFixed(5) : '';
  return (
    'aresample=44100,' +
    detune +
    ',aresample=44100' +
    time +
    ',highpass=f=61,lowpass=f=' +
    cutoff +
    ',lowpass=f=' +
    cutoff
  );
}

// The singer's wink and the foley pop come from two separate takes.
// Keep just the lip smack. The original lead-in was an abrasive whistle.
function flirt(a, source) {
  const jazz = decode(
    resolve(root, source),
    'atrim=start=0.11:end=1.36,' + filter(1, 3490),
  );
  const kiss = decode(
    resolve(root, a.overdub.source),
    'atrim=start=1.08:end=1.349,' + filter(0.84, 3080),
  );
  const track = new Float32Array(Math.round(rate * 1.48));
  for (let i = 0; i < jazz.length; i++)
    track[i] = jazz[i] * Math.min(1, (jazz.length - i) / (rate * 0.038));
  const start = Math.round(rate * 1.19);
  for (let i = 0; i < kiss.length; i++)
    track[start + i] += kiss[i] * 0.27 * Math.min(1, i / (rate * 0.013));
  return track;
}

function play(a, source) {
  const [pitch, cutoff, amount, voice, target] = chairs[a.id];
  const pcm =
    a.id === 'lovelight'
      ? flirt(a, source)
      : decode(resolve(root, source), filter(pitch, cutoff));
  const trim = amount / meter(pcm).peak;
  const out = new Float32Array(
    a.id === 'lovelight' ? pcm.length : decode(resolve(root, source)).length,
  );
  for (let i = 0; i < out.length; i++) {
    const fade = Math.min(
      1,
      i / (rate * 0.003),
      (out.length - i - 1) / (rate * 0.041),
    );
    out[i] = Math.tanh((pcm[i] ?? 0) * trim + voice(i / rate)) * fade;
  }
  const levels = meter(out);
  const gain = Math.min(0.53 / levels.peak, 10 ** (target / 20) / levels.rms);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

function microphone(id) {
  return Object.hasOwn(singers, id) || id === 'lovelight' ? '40k' : '64k';
}

function print(a) {
  const fresh = a.id === 'squish';
  const source = fresh ? newTake.originalPath : dir + a.filename;
  const dest = resolve(output, a.filename);
  const encode = [
    '-ar',
    String(rate),
    '-ac',
    '1',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    microphone(a.id),
    '-map_metadata',
    '-1',
    dest,
  ];
  if (fresh) {
    Object.assign(a, newTake);
    render(['-i', resolve(root, source), '-af', squash, ...encode]);
  } else {
    const pcm = play(a, source);
    render(
      ['-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', ...encode],
      Buffer.from(pcm.buffer),
    );
  }
  const decoded = decode(dest);
  const { peak, rms } = meter(decoded);
  if (!(peak <= 0.631 && rms > 0.01))
    throw Error(a.id + ' failed peak or silence check');
  const duration = Number((decoded.length / rate).toFixed(3));
  const original = fresh
    ? newTake.originalDuration
    : (a.decodedContentDuration ?? a.duration);
  if (Math.abs(duration - original) > 0.006)
    throw Error(a.id + ' changed length');
  const print = readFileSync(dest);
  delete a.normalizationGainDB;
  delete a.normalizationTargetLUFS;
  Object.assign(a, {
    bytes: print.length,
    sampleRate: rate,
    channels: 1,
    codec: 'mp3',
    duration,
    decodedContentDuration: duration,
    peakDBFS: db(peak),
    meanDBFS: db(rms),
    verified: true,
    normalization: fresh
      ? 'Low cut, gentle low-mid lift, treble roll-off and 8.5 dB attenuation.'
      : 'Pitch, filter and local overdubs, RMS balanced with 5.5 dB of headroom before encoding.',
    mix: {
      source,
      recipe: 'scripts/audio/print.mjs',
      sha256: createHash('sha256').update(print).digest('hex'),
    },
    path: 'public/audio/' + a.filename,
  });
}

for (const a of data.artifacts)
  if (Object.hasOwn(chairs, a.id) || a.id === 'squish') print(a);
data.totalBytes = data.artifacts.reduce((n, item) => n + item.bytes, 0);
data.verification.totalBytes = data.totalBytes;
data.modelNote =
  'The original sound effect tool omitted model IDs. The custard boot recording used eleven_text_to_sound_v2. Per-file mix notes supersede the original mastering defaults.';
writeFileSync(
  resolve(output, 'manifest.json'),
  JSON.stringify(data, null, 2) + '\n',
);
