import { MUSIC_HZ, type Instrument } from '../instruments';
import voices from './soloists.json';
import { unpackTake, soundAt } from './sampler';

type Solo = keyof typeof voices;
/** A resident instrument or one of the sampled leads. */
export type Lead = Instrument | Solo;

// Attack, decay, remaining volume, scoop and vibrato after the pick.
// The samples already include the attack and colour of the player.
const gestures = {
  musicalSaw: [0.012, 0.21, 0.64, 0.095, 0.031],
  waterDrum: [0.001, 0.12, 0.41, -0.224, 0.005],
  piccolo: [0.007, 0.18, 0.56, 0.016, 0.013],
  oud: [0.001, 0.17, 0.26, 0.016, 0.005],
  harmonica: [0.012, 0.22, 0.62, -0.109, 0.019],
  pulse: [0.001, 0.113, 0.21, 0.083, 0.004],
} as const;
const wheel = new Float32Array(1024).map((_, i) =>
  Math.sin((i * Math.PI) / 512),
);

/** Preserve the phrasing of the original note. Advance at its measured
 * pitch, sustain the crossfaded tail and release at the swung cell edge. */
export function leadNote(
  out: Float32Array,
  lead: Solo,
  at: number,
  span: number,
  midi: number,
  gain: number,
  dive = 0,
) {
  const { hz, loop, audio } = voices[lead];
  const [rise, fall, sustain, scoop, shake] = gestures[lead];
  const samples = unpackTake(audio);
  const start = Math.round(at * MUSIC_HZ);
  const n = Math.min(out.length - start, Math.round(span * MUSIC_HZ));
  const attack = rise * MUSIC_HZ;
  const release = Math.min(n / 3, 0.032 * MUSIC_HZ);
  const pitch = (440 * 2 ** ((midi - 69) / 12)) / hz;
  const drop = 2 ** (dive / 12) - 1;
  const decay = Math.exp(-1 / (MUSIC_HZ * fall));
  let pos = 0;
  let swell = 1;
  let bend: number = scoop;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const vibrato =
      shake * (wheel[Math.floor((i * 5.76 * 1024) / MUSIC_HZ) & 1023] ?? 0);
    const edge = Math.min(1, i / attack, (n - i - 1) / release);
    const amplitude = gain * edge * (sustain + (1 - sustain) * swell);
    out[start + i] =
      (out[start + i] ?? 0) + amplitude * soundAt(samples, pos, loop);
    pos += pitch * (1 + bend + vibrato + drop * t * t * t);
    if (pos >= samples.length) pos -= loop;
    bend *= 0.993;
    swell *= decay;
  }
}
