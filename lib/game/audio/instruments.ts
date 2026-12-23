import { hashSeed, random } from '../content';
import { fadeTail } from './envelope';

/** The highest score partial stays below 8 kHz, so the whole band fits in mono at 16 kHz. */
export const MUSIC_HZ = 16000;
const SIZE = 2048;
const MASK = SIZE - 1;
const TAU = Math.PI * 2;
const sine = new Float32Array(SIZE).map((_, i) => Math.sin((TAU * i) / SIZE));

type Patch = [
  harmonics: number[],
  attackMs: number,
  decayMs: number,
  sustain: number,
  scoop: number,
  vibrato: number,
  shimmer: number,
];

/** Instruments that can take a pitched line in the score. */
export type Instrument =
  | 'jawHarp'
  | 'carillon'
  | 'mutedTrumpet'
  | 'talkbox'
  | 'fife'
  | 'theremin'
  | 'steelpan'
  | 'harpsichord'
  | 'bassoon'
  | 'soprano'
  | 'reed'
  | 'celesta'
  | 'banjo'
  | 'marimba'
  | 'organ'
  | 'clav'
  | 'keys'
  | 'orbit'
  | 'ghost'
  | 'brass'
  | 'bass';

// Harmonic balance, envelope, initial pitch bend, vibrato, detuned companion.
const patches: Record<Instrument, Patch> = {
  jawHarp: [[0.36, 1, 0.42, 0.75, 0.28, 0.49], 1, 91, 0.08, 0.43, 0.021, 2.94],
  carillon: [[1, 0.28, 0.61, 0.09, 0.14], 2, 247, 0.16, 0.011, 0, 2.776],
  mutedTrumpet: [
    [0.27, 0.62, 1, 0.47, 0.45],
    15,
    121,
    0.39,
    -0.21,
    0.019,
    1.99,
  ],
  talkbox: [[0.6, 0.17, 0.92, 0.71, 0.08, 0.34], 6, 84, 0.48, 0.17, 0.016, 1.5],
  fife: [[1, 0.06, 0.24, 0.1, 0.08], 12, 108, 0.51, 0.067, 0.009, 3.014],
  theremin: [[1, 0.075, 0.025], 25, 258, 0.85, -0.4, 0.029, 1.996],
  steelpan: [[1, 0.45, 0.08, 0.32], 1, 108, 0.045, 0.058, 0.003, 2.65],
  harpsichord: [[0.79, 0.74, 0.56, 0.27, 0.33], 1, 86, 0.12, 0.019, 0, 2.02],
  bassoon: [[0.54, 1, 0.81, 0.04, 0.32], 15, 197, 0.48, -0.132, 0.01, 0.995],
  soprano: [[1, 0.64, 0.41, 0.09], 31, 222, 0.81, -0.14, 0.038, 1.016],
  reed: [[1, 0.14, 0.64, 0.05, 0.29], 19, 268, 0.63, 0.125, 0.02, 1.97],
  celesta: [[1, 0.1, 0.29, 0.09], 1, 151, 0.015, 0.006, 0.001, 3.36],
  banjo: [[0.88, 0.71, 0.25, 0.36, 0.21], 1, 68, 0.03, 0.045, 0.002, 2.008],
  marimba: [[1, 0.08, 0.04, 0.39], 2, 94, 0.02, 0.013, 0, 3.96],
  organ: [[0.88, 0.53, 0.7, 0.08, 0.24], 9, 150, 0.67, -0.055, 0.013, 1.013],
  clav: [[0.85, 0.71, 0.18, 0.26, 0.27], 2, 92, 0.055, 0.116, 0.007, 0.994],
  keys: [[1, 0.36, 0.11, 0.05], 8, 208, 0.14, 0.008, 0.004, 2.01],
  orbit: [[1, 0.08, 0.43, 0.04, 0.12], 5, 162, 0.4, -0.19, 0.007, 2.003],
  ghost: [[1, 0.16, 0.09], 27, 290, 0.67, -0.17, 0.032, 1.009],
  brass: [[0.92, 0.87, 0.61, 0.32, 0.21], 17, 105, 0.56, -0.24, 0.012, 0.991],
  bass: [[1, 0.48, 0.2, 0.1], 4, 147, 0.23, 0.037, 0.002, 1.99],
};

const waves = new Map<Instrument, Float32Array>();

/** Only the house instruments can be played without a sampled soloist. */
export function houseInstrument(lead: string): lead is Instrument {
  return Object.prototype.hasOwnProperty.call(patches, lead);
}

function wavetable(instrument: Instrument) {
  const cached = waves.get(instrument);
  if (cached) return cached;
  const data = new Float32Array(SIZE);
  const [harmonics] = patches[instrument];
  for (let i = 0; i < SIZE; i++) {
    let sum = 0;
    for (let n = 0; n < harmonics.length; n++) {
      sum += (harmonics[n] ?? 0) * (sine[(i * (n + 1)) & MASK] ?? 0);
    }
    data[i] = sum;
  }
  waves.set(instrument, data);
  return data;
}

/** Write a note into the shared grid. Pitch and optional final dive are
 * MIDI semitones. Times are in seconds and gain is relative to this part. */
export function note(
  out: Float32Array,
  instrument: Instrument,
  at: number,
  span: number,
  midi: number,
  gain: number,
  dive = 0,
) {
  const start = Math.round(at * MUSIC_HZ);
  const count = Math.min(out.length - start, Math.round(span * MUSIC_HZ));
  const wave = wavetable(instrument);
  const [, rise, fall, sustain, scoop, vibrato, shimmer] = patches[instrument];
  const attack = (MUSIC_HZ * rise) / 1000;
  const release = Math.min(0.03 * MUSIC_HZ, count / 3);
  const decay = Math.exp(-1000 / (fall * MUSIC_HZ));
  const step = ((440 * SIZE) / MUSIC_HZ) * 2 ** ((midi - 69) / 12);
  const endBend = 2 ** (dive / 12) - 1;
  let phase = 0;
  let loudness = 1;
  let bend = scoop;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const lfo = sine[((i * 5.7 * SIZE) / MUSIC_HZ) & MASK] ?? 0;
    phase += step * (1 + bend + vibrato * lfo + endBend * t * t * t);
    bend *= 0.995;
    const edge = Math.min(1, i / attack, (count - i - 1) / release);
    const envelope = edge * (sustain + (1 - sustain) * loudness);
    loudness *= decay;
    const tone =
      (wave[phase & MASK] ?? 0) + 0.19 * (sine[(phase * shimmer) & MASK] ?? 0);
    out[start + i] = (out[start + i] ?? 0) + tone * envelope * gain;
  }
}

type Drum = 'kick' | 'snare' | 'tick' | 'block' | 'sleigh';
const drums = new Map<Drum, Float32Array>();
const duration: Record<Drum, number> = {
  kick: 0.19,
  snare: 0.138,
  tick: 0.067,
  block: 0.074,
  sleigh: 0.17,
};

function drumSound(drum: Drum) {
  const cached = drums.get(drum);
  if (cached) return cached;
  const noise = random(hashSeed(drum));
  const pcm = new Float32Array(Math.round(duration[drum] * MUSIC_HZ));
  let phase = 0,
    previous = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / MUSIC_HZ;
    const white = noise() * 2 - 1;
    const brush = white - previous;
    previous = white;
    phase += (TAU * (57 + 152 * Math.exp(-t * 56))) / MUSIC_HZ;
    const sample = drumColor(drum, phase, t, white, brush);
    const envelope = Math.min(1, i / 16) * Math.exp((-5 * i) / pcm.length);
    pcm[i] = sample * envelope;
  }
  // The exponential never reaches silence. Release the four samples once.
  fadeTail(pcm, MUSIC_HZ);
  drums.set(drum, pcm);
  return pcm;
}

/** A strap of small bells. They never ring at quite the same moment. */
function jingle(time: number) {
  const rattle = 0.55 + 0.45 * Math.abs(Math.sin(TAU * 17 * time));
  const bells =
    Math.sin(TAU * 3140 * time) +
    0.8 * Math.sin(TAU * 4470 * time + 1.1) +
    0.7 * Math.sin(TAU * 5830 * time + 0.4) +
    0.5 * Math.sin(TAU * 7210 * time + 2.3);
  return 0.34 * rattle * bells;
}

function drumColor(
  drum: Drum,
  phase: number,
  time: number,
  white: number,
  brush: number,
) {
  switch (drum) {
    case 'kick':
      return (
        Math.sin(phase) +
        0.35 * Math.sin(2 * phase) +
        0.22 * Math.sin(3 * phase) +
        0.14 * Math.sin(4 * phase) +
        white * Math.exp(-time * 420)
      );
    case 'snare':
      return 0.78 * white + 0.37 * brush + 0.44 * Math.sin(TAU * 193 * time);
    case 'block':
      return (
        Math.sin(TAU * 704 * time) +
        0.62 * Math.sin(TAU * 1139 * time) +
        white * 0.35
      );
    case 'sleigh':
      return jingle(time) + brush * 0.12;
    case 'tick':
      return brush * 0.7 + 0.13 * Math.sin(TAU * 5320 * time);
  }
}

/** Place one repeatable hit, sharing the drum samples across worlds. */
export function hit(out: Float32Array, drum: Drum, at: number, gain: number) {
  const start = Math.round(at * MUSIC_HZ);
  const remaining = out.length - start;
  if (remaining <= 0) return;
  const cached = drumSound(drum);
  // A final pickup can cross the loop boundary. Fade its copy before the
  // room reflection, without touching simultaneous notes or the cached hit.
  const pulse =
    remaining < cached.length
      ? fadeTail(cached.slice(0, remaining), MUSIC_HZ)
      : cached;
  for (let i = 0; i < pulse.length; i++) {
    out[start + i] = (out[start + i] ?? 0) + gain * (pulse[i] ?? 0);
  }
}

// The last sounds of the previous bar feed the first tap. A one-pole
// lowpass darkens each repeat so the fast notes still have a clear attack.
function delay(out: Float32Array, seconds: number, amount: number) {
  let previous = 0;
  let read = out.length - Math.round(seconds * MUSIC_HZ);
  for (let i = 0; i < out.length; i++) {
    previous += 0.52 * ((out[read] ?? 0) - previous);
    out[i] = (out[i] ?? 0) + amount * previous;
    if (++read === out.length) read = 0;
  }
}

/** A short room reflection followed by a tempo-synced delay. Both are
 * printed to the loop once and cost no extra audio nodes during playback. */
export function echo(out: Float32Array, seconds: number, amount: number) {
  delay(out, 0.036, amount * 0.6);
  delay(out, seconds, amount);
}

/** Keep the mix close to the mastered game tracks and reserve peak
 * headroom even when all three parts play together at full level. */
export function master(out: Float32Array, rms: number, ceiling: number) {
  let sum = 0,
    peak = 0,
    dc = 0;
  for (let i = 0; i < out.length; i++) {
    const sample = out[i] ?? 0;
    dc += 0.006 * (sample - dc);
    const value = sample - dc;
    const edge = Math.min(1, i / 24, (out.length - 1 - i) / 64);
    const rounded = (edge * value) / (1 + 0.35 * Math.abs(value));
    sum += rounded * rounded;
    peak = Math.max(peak, Math.abs(rounded));
    out[i] = rounded;
  }
  if (sum === 0) return;
  const gain = Math.min(ceiling / peak, rms / Math.sqrt(sum / out.length));
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) * gain;
  out[0] = out[out.length - 1] = 0;
}
