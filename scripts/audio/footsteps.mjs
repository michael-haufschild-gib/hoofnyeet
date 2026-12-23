// FFMPEG=... node scripts/audio/footsteps.mjs
// A shared dive and the physical hit fit in one stereo print. The mono
// shoe answers stay separate so the crash clock can release each one.
import { shoePrint } from './strike.mjs';
import {
  fixed,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';
import { writeFileSync } from 'node:fs';
import recordings from '../../assets/audio/footsteps/recordings.json' with { type: 'json' };

const directory = 'assets/audio/footsteps/';
const effects = {
  // Duration, followed by [source, in, playback rate, level, offset, rate ramp].
  // A short downward pitch slide takes the last breath out of the clown horn.
  heel: null,
  suck: [0.414, ['suck', 0.062, 1.18, 1]],
  twang: [0.348, ['twang', 0, 0.91, 1], ['elastic', 0, 1.33, 0.43, 0.029]],
  crack: null,
  honk: [0.478, ['honk', 0.017, 1.02, 1, 0, -0.59]],
  fly: [
    0.39,
    ['fly', 0.032, 1.22, 1, 0.071],
    ['mosquito', 0.57, 1, 0.44],
    ['snap', 0.032, 1.62, 0.62, 0.349],
  ],
  hiss: [0.48, ['hiss', 0, 0.89, 1]],
  boo: [0.568, ['boo', 0, 1.18, 1, 0.364], ['laugh', 0, 1.12, 0.55]],
  snap: [0.212, ['snap', 0.027, 1, 1]],
};
function layer(buffer, [name, start, speed, gain, at = 0, ramp = 0]) {
  const take = recordings.find((r) => r.id === 'sole-' + name);
  const source = pcm(take.originalPath, 'highpass=f=68,lowpass=f=6350');
  const end = source.length;
  const level = gain / Math.max(...source.map(Math.abs));
  let tick = samples(start);
  const offset = samples(at);
  for (let i = offset; i < buffer.length && tick < end - 1; i++) {
    const j = Math.floor(tick);
    const fade = Math.min(1, (i - offset) / 64, (end - tick) / 500);
    const value = source[j] + (source[j + 1] - source[j]) * (tick - j);
    buffer[i] += level * fade * value;
    tick += speed + (ramp * (i - offset)) / buffer.length;
  }
  return { ...take, originalDuration: fixed(source.length / rate) };
}
function master(id, effect) {
  if (!effect) return shoePrint(id);
  const [span, ...layers] = effect;
  const track = new Float32Array(samples(span));
  const [take, ...support] = layers.map((part) => layer(track, part));
  return printMono(take, track, 'scripts/audio/footsteps.mjs', support);
}
const prints = Object.entries(effects).map(([id, effect]) =>
  master(id, effect),
);
writeFileSync(
  directory + 'prints.json',
  JSON.stringify(prints, null, 2) + '\n',
);
writePrints(prints);
console.table(
  prints.map(({ id, bytes, peakDBFS, meanDBFS, duration }) => ({
    id,
    bytes,
    peakDBFS,
    meanDBFS,
    duration,
  })),
);
