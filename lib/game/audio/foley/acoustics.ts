import { hashSeed, random } from '../../content';
import { ARCADE_SAMPLE_RATE as rate } from '../synth';

/** Phase advance per sample for one hertz, in radians. */
export const radiansPerHz = (2 * Math.PI) / rate;

/** A pressure change with a smooth arrival at each end. */
export function ramp(t: number, start: number, end: number) {
  if (t <= start) return 0;
  if (t >= end) return 1;
  const u = (t - start) / (end - start);
  return u * u * (3 - 2 * u);
}

/** Parallel resonator for a throat, air column or cavity. Center frequency
 * and bandwidth are in Hz. The two zeros reject DC and Nyquist hiss. */
export function resonate(center: number, width: number) {
  const r = Math.exp((-Math.PI * width) / rate);
  const a = 2 * r * Math.cos(center * radiansPerHz);
  const b = r * r;
  let y = 0,
    old = 0;
  return (input: number) => {
    const next = (1 - r) * input + a * y - b * old;
    const sample = next - old;
    old = y;
    y = next;
    return sample;
  };
}

/** Non-looping offline tape. Each part has its own pressure envelope. Room
 * tails run forward only, so the end can't bleed into a lightning strike. */
export class FoleyTape {
  readonly pcm: Float32Array;
  readonly roll: () => number;

  constructor(seconds: number, key: string) {
    this.pcm = new Float32Array(Math.round(rate * seconds));
    this.roll = random(hashSeed(key));
  }

  /** Bipolar air turbulence, reseeded independently for every take. */
  air() {
    return this.roll() * 2 - 1;
  }

  /** Print a layer at a sample-accurate offset. Times are seconds. */
  mix(at: number, duration: number, play: (t: number) => number) {
    const start = Math.round(rate * at);
    const count = Math.min(
      Math.round(rate * duration),
      this.pcm.length - start,
    );
    for (let n = 0; n < count; n++) {
      const i = start + n;
      // Switch off the individual layer before summing. A tail in the
      // middle of a thunderclap never reaches the master fade.
      const release = ramp(count - 1 - n, 0, 0.002 * rate);
      this.pcm[i] = (this.pcm[i] ?? 0) + play(n / rate) * release;
    }
  }

  /** A dark, decaying reflection. Absorption is stronger at lower openness. */
  reflect(after: number, gain: number, openness: number) {
    const delay = Math.round(rate * after);
    let previous = 0;
    for (let i = delay; i < this.pcm.length; i++) {
      const dry = this.pcm[i - delay] ?? 0;
      previous += openness * (dry - previous);
      this.pcm[i] = (this.pcm[i] ?? 0) + gain * previous;
    }
  }

  /** Keys and switches have a blunt impact followed by a loose metallic catch. */
  clack(at: number, center: number, force: number) {
    const body = resonate(center, center * 0.44);
    const rim = resonate(center * 2.16, 380);
    let pressure = 1;
    this.mix(at, 0.027, () => {
      const tap = this.air() * pressure;
      pressure *= 0.978;
      return force * (body(tap) + 0.37 * rim(tap));
    });
  }
}
