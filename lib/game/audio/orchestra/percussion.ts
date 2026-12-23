import type { WorldId } from '../../content';
import { MUSIC_HZ } from '../instruments';
import takes from './percussion.json';
import { soundAt, unpackTake } from './sampler';

type Instrument = keyof typeof takes;

/** A pitch-shifted studio take written into the accompaniment once per
 * booking. A final hit can overrun a bar but must never click at the seam. */
export function strike(
  out: Float32Array,
  id: Instrument,
  at: number,
  gain: number,
  rate = 1,
) {
  const samples = unpackTake(takes[id]);
  const start = Math.round(at * MUSIC_HZ);
  const n = Math.min(out.length - start, Math.floor(samples.length / rate));
  for (let i = 0; i < n; i++) {
    const level = soundAt(samples, i * rate);
    const fade = Math.min(1, (n - i - 1) / 32);
    out[start + i] = (out[start + i] ?? 0) + level * gain * fade;
  }
}

/** Let the last local sound land alone after the failed-jump brass. */
export function rimshot(out: Float32Array, world: WorldId) {
  if (hasTake(world)) strike(out, world, 1.829, 0.69, 0.807);
}

/** The first three circuits retain their original rhythm and endings. */
export function hasTake(world: WorldId): world is Instrument {
  return world in takes;
}
