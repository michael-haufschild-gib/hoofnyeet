// Shared mobile mixdown. Measure the decoded MP3 after its final trim.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

export const rate = 22050;
export const samples = (seconds) => Math.round(rate * seconds);
export const fixed = (n) => Number(n.toFixed(3));
const db = (v) => Number((20 * Math.log10(v)).toFixed(1));

/** Loudness of an open mouth 25 times a second, one base 36 digit each.
 * It shuts after `end` seconds. */
export function mouth(take, end = Infinity) {
  const tick = samples(0.04);
  const levels = [];
  for (let i = 0; i < take.length; i += tick) {
    const part = take.slice(i, i + tick);
    const power = part.reduce((n, v) => n + v * v, 0) / tick;
    levels.push(i / rate < end ? Math.sqrt(power) : 0);
  }
  const top = Math.max(...levels);
  return levels
    .map((level) => Math.round(35 * (level / top) ** 0.7).toString(36))
    .join('');
}

// Read after the final encode so another session's published recordings
// are retained, even when a long mastering pass started before they landed.
export function writePrints(prints) {
  const path = 'public/audio/manifest.json';
  const ledger = JSON.parse(readFileSync(path, 'utf8'));
  for (const print of prints) {
    const i = ledger.artifacts.findIndex((entry) => entry.id === print.id);
    if (i >= 0) ledger.artifacts[i] = print;
    else ledger.artifacts.push(print);
  }
  ledger.verification.count = ledger.artifacts.length;
  ledger.totalBytes = ledger.artifacts.reduce((n, item) => n + item.bytes, 0);
  ledger.verification.totalBytes = ledger.totalBytes;
  writeFileSync(path, JSON.stringify(ledger, null, 2) + '\n');
}

function convert(args, input) {
  return execFileSync(
    process.env.FFMPEG ?? 'ffmpeg',
    ['-v', 'error', '-y', ...args],
    { input },
  );
}
export function pcm(file, filter = 'anull', channels = 1) {
  const bytes = convert([
    '-i',
    file,
    '-af',
    filter,
    '-ac',
    String(channels),
    '-ar',
    String(rate),
    '-f',
    'f32le',
    '-',
  ]);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
}

export function printMono(take, track, recipe, support = [], ceiling = 0.535) {
  for (let i = 0; i < track.length; i++) {
    const release = Math.min(1, (track.length - 1 - i) / samples(0.038));
    track[i] = Math.tanh(track[i] * 1.32) * release;
  }
  const scale = ceiling / Math.max(...track.map(Math.abs));
  const normalized = track.map((s) => s * scale);
  return encode(take, normalized, recipe, support, 1);
}

// The stereo print already has separate ceilings for wind and liquid.
export function printShoe(take, mix, layers, hit) {
  const print = encode(
    take,
    mix,
    'scripts/audio/strike.mjs',
    layers.map((originalPath) => ({ originalPath })),
    2,
  );
  print.mix.hit = Math.round(hit * 1000);
  print.normalization =
    'Stereo, centered impact, panned splash, separate wind and impact peaks. Hit offset in milliseconds.';
  if (print.bytes > 7168) throw Error('Oversize shoe ' + take.id);
  return print;
}

function encode(take, normalized, recipe, support, channels) {
  const span = normalized.length / (rate * channels);
  const id = take.id;
  const filename = id + '.mp3';
  const path = 'public/audio/' + filename;
  convert(
    [
      '-ar',
      String(rate),
      '-ac',
      String(channels),
      '-f',
      'f32le',
      '-i',
      '-',
      '-map_metadata',
      '-1',
      '-c:a',
      'libmp3lame',
      '-b:a',
      channels === 1 ? '48k' : '64k',
      path,
    ],
    Buffer.from(normalized.buffer),
  );
  const out = pcm(path, 'anull', channels);
  const duration = fixed(out.length / (rate * channels));
  const peakDBFS = db(Math.max(...out.map(Math.abs)));
  const meanDBFS = db(
    Math.sqrt(out.reduce((n, v) => n + v * v, 0) / out.length),
  );
  // FFmpeg 9 keeps the 529 samples of decoder delay at the front.
  const lead = duration - span;
  if (!(peakDBFS <= -4 && meanDBFS >= -32 && lead > -0.001 && lead < 0.025))
    throw Error(
      'Check the levels in ' +
        id +
        ' ' +
        peakDBFS +
        ' ' +
        meanDBFS +
        ' ' +
        duration,
    );
  const bytes = readFileSync(path);
  const mix = {
    source: take.originalPath,
    recipe,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  if (support.length) mix.layers = support.map((s) => s.originalPath);
  return {
    ...take,
    kind: 'sfx',
    generationSuccess: true,
    loopCandidate: false,
    filename,
    bytes: bytes.length,
    sampleRate: rate,
    channels,
    codec: 'mp3',
    duration,
    decodedContentDuration: duration,
    peakDBFS,
    meanDBFS,
    verified: true,
    normalization:
      'Filtered attacks and pitch slides. Mono with 5.4 dB headroom before encoding.',
    mix,
    path,
  };
}
