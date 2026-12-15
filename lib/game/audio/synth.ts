import { hashSeed, random } from '../content';

/** Mono sample rate shared by the offline renderer and Web Audio buffers. */
export const ARCADE_SAMPLE_RATE = 22050;
const HZ = ARCADE_SAMPLE_RATE;
const TAU = Math.PI * 2;

type Pitch = readonly [start: number, bend: number, end: number];

/** The first formant opens from throat to mouth. The second stays nasal.
 * Frequencies are Hz, vibrato is Hz, depth and breath are linear fractions. */
export interface VocalTract {
  throat: number;
  mouth: number;
  nose: number;
  vibrato: number;
  depth: number;
  breath: number;
}

/** Articulation and action sounds for a single animal rider. */
export interface Animal {
  tract: VocalTract;
  chirp: [number, number, number];
  deploy: (s: Synth, tract: VocalTract) => void;
}

function glide(pitch: Pitch, age: number) {
  const rising = age < 0.28;
  const t = rising ? age / 0.28 : (age - 0.28) / 0.72;
  const a = rising ? pitch[0] : pitch[1];
  const b = rising ? pitch[1] : pitch[2];
  return a + (b - a) * t * t * (3 - 2 * t);
}

/** One short sound assembled in memory. Layers use seconds and linear gains.
 * Each render restarts the seeded breath and percussion independently. */
export class Synth {
  private samples = new Float32Array(HZ);
  private end = 0;
  private noise: () => number;

  constructor(seed: string) {
    this.noise = random(hashSeed(seed));
  }

  private layer(
    at: number,
    duration: number,
    gain: number,
    wave: (time: number, age: number) => number,
  ) {
    const start = Math.round(at * HZ);
    const size = Math.round(duration * HZ);
    this.end = Math.max(this.end, start + size);
    const attack = Math.min(64, size / 8);
    const release = Math.min(512, size / 4);
    for (let i = 0; i < size; i++) {
      const p = Math.min(1, i / attack, (size - 1 - i) / release);
      const envelope = p * p * (3 - 2 * p);
      const previous = this.samples[start + i] ?? 0;
      this.samples[start + i] =
        previous + gain * envelope * wave(i / HZ, i / size);
    }
  }

  /** Damped mallet with a slightly stretched overtone. */
  tone(
    at: number,
    duration: number,
    pitch: number | Pitch,
    gain: number,
    decay = 3.4,
    brightness = 0.22,
  ) {
    let phase = 0;
    this.layer(at, duration, gain, (_, age) => {
      const frequency = typeof pitch === 'number' ? pitch : glide(pitch, age);
      phase += (TAU * frequency) / HZ;
      const wave = Math.sin(phase) + brightness * Math.sin(phase * 2.013);
      return wave * Math.exp(-decay * age);
    });
  }

  /** Filtered burst for breath, claps and the click of a beak. */
  snap(at: number, duration: number, gain: number) {
    let low = 0;
    this.layer(at, duration, gain, (_, age) => {
      low += (2 * this.noise() - 1 - low) * 0.58;
      return low * Math.exp(-4 * age);
    });
  }

  /** A glottal pulse opens a Hann window on two resonances. Reset them at
   * each closed glottis so even a wide pitch bend keeps the same vowel. */
  call(
    at: number,
    duration: number,
    pitch: Pitch,
    tract: VocalTract,
    gain = 1,
  ) {
    let cycle = 0,
      mouth = 0,
      nose = 0,
      breath = 0;
    this.layer(at, duration, gain, (t, age) => {
      const open = 4 * age * (1 - age);
      const vibrato = Math.sin(TAU * tract.vibrato * t);
      const fundamental = glide(pitch, age) * (1 + tract.depth * vibrato);
      const first = tract.throat + (tract.mouth - tract.throat) * open;
      const second = tract.nose * (0.86 + 0.14 * open);
      cycle += fundamental / HZ;
      mouth += (TAU * first) / HZ;
      nose += (TAU * second) / HZ;
      if (cycle >= 1) {
        cycle -= 1;
        mouth = (TAU * cycle * first) / fundamental;
        nose = (TAU * cycle * second) / fundamental;
      }
      const gate = 0.5 - 0.5 * Math.cos(TAU * cycle);
      const formants = 0.78 * Math.sin(mouth) + 0.52 * Math.sin(nose);
      const tone =
        0.42 * Math.sin(TAU * cycle) + 0.12 * Math.sin(2 * TAU * cycle);
      breath += (2 * this.noise() - 1 - breath) * 0.46;
      const air = breath * tract.breath * (0.6 + gate);
      return (tone + formants * gate + air) * (0.85 + 0.15 * vibrato);
    });
  }

  /** Remove DC, round transients and match the level while reserving
   * at least 4 dB of peak headroom for overlapping game effects. */
  finish(targetRms = 0.135) {
    const pcm = this.samples.slice(0, this.end);
    let dc = 0,
      energy = 0,
      peak = 0;
    for (let i = 0; i < pcm.length; i++) {
      const sample = pcm[i] ?? 0;
      dc += (sample - dc) * 0.009;
      const tail = Math.min(1, (pcm.length - 1 - i) / 88);
      const value = Math.tanh(sample - dc) * tail;
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
      pcm[i] = value;
    }
    if (!energy) return pcm;
    const rms = Math.sqrt(energy / pcm.length);
    const gain = Math.min(0.62 / peak, targetRms / rms);
    for (let i = 0; i < pcm.length; i++) pcm[i] = (pcm[i] ?? 0) * gain;
    pcm[0] = pcm[pcm.length - 1] = 0;
    return pcm;
  }
}
