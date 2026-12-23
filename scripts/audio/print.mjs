// FFMPEG=... node scripts/audio/print.mjs [--mobile | --freestyle] [audition directory]
// Authoring only. Production ships stand-alone mixes, never the raw sources.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bookEffects, mobileTake } from './mobile.mjs';
import { chairs, singers, squash } from './pit.mjs';

const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const root = resolve(import.meta.dirname, '../..');
const flags = process.argv.slice(2);
const output = resolve(
  flags.find((v) => !v.startsWith('--')) ?? resolve(root, 'public/audio'),
);
const manifest = resolve(root, 'public/audio/manifest.json');
const data = JSON.parse(readFileSync(manifest, 'utf8'));
const dir = 'assets/audio/pit/';
const newTake = JSON.parse(
  readFileSync(resolve(root, dir + 'custard-boot.json'), 'utf8'),
);
const rate = 22050;
const freestyle = JSON.parse(
  readFileSync(resolve(root, dir + 'freestyle.json'), 'utf8'),
);

mkdirSync(output, { recursive: true });

function render(args, input) {
  return execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { input });
}

function decode(file, filter = 'anull', channels = 1) {
  const raw = render([
    '-i',
    file,
    '-af',
    filter,
    '-ar',
    String(rate),
    '-ac',
    String(channels),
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
  if (id === 'hide-scrape') return '32k';
  return take(id) || Object.hasOwn(singers, id) || id === 'lovelight'
    ? '40k'
    : '64k';
}

function take(id) {
  return freestyle.find((t) => t.id === id);
}

// Normalize once from the retained CLI originals. Short bursts deliberately
// leave room for foley, music and the next thumb press.
function addTakes() {
  for (const source of freestyle) {
    const { id, originalPath } = source;
    const originalDuration = Number(
      (decode(resolve(root, originalPath)).length / rate).toFixed(3),
    );
    const entry = data.artifacts.find((a) => a.id === id) ?? {};
    Object.assign(entry, source, {
      kind: 'sfx',
      generator: 'elevenlabs text-to-sound-effects convert',
      model: 'eleven_text_to_sound_v2',
      generatedAt: '2026-12-18',
      generationSuccess: true,
      originalDuration,
      loopCandidate: false,
      filename: id + '.mp3',
    });
    if (!data.artifacts.includes(entry)) data.artifacts.push(entry);
  }
}

// A hard snap and the delayed wet spray become one voice and one
// download. Mix before the low cut so the quieter take keeps its tail.
function takeMix(source, effect) {
  const eq = 'highpass=f=65,lowpass=f=5400';
  const gain = 'volume=' + effect.levelDB + 'dB';
  const layer = effect.overdub;
  const input = ['-i', resolve(root, source)];
  if (!layer) return [...input, '-af', eq + ',' + gain];
  return [
    ...input,
    '-i',
    resolve(root, layer.source),
    '-filter_complex',
    '[0:a]' +
      gain +
      '[hit];[1:a]volume=' +
      layer.levelDB +
      'dB[spray];[hit][spray]amix=inputs=2:duration=first:normalize=0,' +
      eq,
  ];
}

function print(a, mobile) {
  const fresh = a.id === 'squish';
  const effect = take(a.id);
  const source =
    mobile?.source ??
    effect?.originalPath ??
    (fresh ? newTake.originalPath : dir + a.filename);
  const dest = resolve(output, a.filename);
  const channels = String(mobile?.channels ?? 1);
  const encode = [
    '-ar',
    String(rate),
    '-ac',
    channels,
    '-codec:a',
    'libmp3lame',
    '-b:a',
    mobile?.bitrate ?? microphone(a.id),
    '-map_metadata',
    '-1',
    dest,
  ];
  if (effect) {
    render([...takeMix(source, effect), ...encode]);
  } else if (fresh) {
    Object.assign(a, newTake);
    render(['-i', resolve(root, source), '-af', squash, ...encode]);
  } else {
    const pcm = mobile?.pcm ?? play(a, source);
    render(
      [
        '-f',
        'f32le',
        '-ar',
        String(rate),
        '-ac',
        channels,
        '-i',
        '-',
        ...encode,
      ],
      Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
    );
  }
  inspect(a, dest, source, effect, fresh, mobile);
}

function mastering(effect, fresh, mobile) {
  if (mobile) return mobile.normalization;
  if (effect)
    return 'Mono, low cut at 65 Hz, treble roll-off at 5400 Hz. See levelDB for mix gain.';
  if (fresh)
    return 'Low cut, gentle low-mid lift, treble roll-off and 8.5 dB attenuation.';
  return 'Pitch, filter and local overdubs, RMS balanced with 5.5 dB of headroom before encoding.';
}

function inspect(a, dest, source, effect, fresh, mobile) {
  const channels = mobile?.channels ?? 1;
  const decoded = decode(dest, 'anull', channels);
  const { peak, rms } = meter(decoded);
  if (!(peak <= 0.631 && rms > 0.01))
    throw Error(a.id + ' failed peak or silence check');
  const duration = Number((decoded.length / channels / rate).toFixed(3));
  const original =
    effect || fresh
      ? a.originalDuration
      : (a.decodedContentDuration ?? a.duration);
  if (Math.abs(duration - (mobile?.duration ?? original)) > 0.006)
    throw Error(a.id + ' changed length');
  const print = readFileSync(dest);
  delete a.normalizationGainDB;
  delete a.normalizationTargetLUFS;
  Object.assign(a, {
    bytes: print.length,
    sampleRate: rate,
    channels,
    codec: 'mp3',
    duration,
    decodedContentDuration: duration,
    peakDBFS: db(peak),
    meanDBFS: db(rms),
    verified: true,
    normalization: mastering(effect, fresh, mobile),
    mix: {
      source,
      recipe: 'scripts/audio/print.mjs',
      sha256: createHash('sha256').update(print).digest('hex'),
    },
    path: 'public/audio/' + a.filename,
  });
}

if (!flags.includes('--mobile')) addTakes();
if (!flags.includes('--freestyle')) bookEffects(data.artifacts);
for (const a of data.artifacts) {
  const mobile = flags.includes('--freestyle')
    ? undefined
    : mobileTake(a, decode, meter, rate);
  if (mobile) print(a, mobile);
  else if (
    !flags.includes('--mobile') &&
    (take(a.id) ||
      (!flags.includes('--freestyle') &&
        (Object.hasOwn(chairs, a.id) || a.id === 'squish')))
  )
    print(a);
}
data.verification.count = data.artifacts.length;
data.totalBytes = data.artifacts.reduce((n, item) => n + item.bytes, 0);
data.verification.totalBytes = data.totalBytes;
data.modelNote =
  'The original sound effect tool omitted model IDs. The custard boot, freestyle and mobile overdubs used eleven_text_to_sound_v2. Per-file mix notes supersede the original mastering defaults.';
writeFileSync(
  resolve(output, 'manifest.json'),
  JSON.stringify(data, null, 2) + '\n',
);
