import { ariaRate } from '../../catalogue/encores/aria';
import { master } from '../instruments';
import { FoleyTape } from './acoustics';
import { thunder, crack, sizzle, flare, xray } from './weather';
import { tenor, oh, snort } from './voices';
import { raspberry, concertina } from './bellows';
import { cork, ray, ricochet, shutter, twang } from './optics';
import { aria, reply, flub, gargle } from './opera';
import { ARCADE_SAMPLE_RATE } from '../synth';

/** All local one-shots. Their IDs travel in ordinary replay sound events. */
export const FOLEY_AUDIO = [
  'foley-thunder',
  'foley-crack',
  'foley-sizzle',
  'foley-flare',
  'foley-xray',
  'foley-tenor',
  'foley-oh',
  'foley-snort',
  'foley-raspberry',
  'foley-concertina',
  'foley-aria',
  'foley-reply',
  'foley-flub',
  'foley-gargle',
  'foley-shutter',
  'foley-ray',
  'foley-return',
  'foley-cork',
  'foley-twang',
] as const;

/** An exact event sound, independent of the MP3 catalogue. */
export type FoleyId = (typeof FOLEY_AUDIO)[number];

/** Rate shared with the other locally generated effect buffers. */
export const FOLEY_SAMPLE_RATE = ARCADE_SAMPLE_RATE;
const known = new Set<string>(FOLEY_AUDIO);

/** Reject unknown recording labels before allocating an audio buffer. */
export function isFoleyAudio(sound?: string): sound is FoleyId {
  return !!sound && known.has(sound);
}

/** Match the lead-in and sung pitch to the note in this recording. */
export function foleyRate(voice: FoleyId, take?: number) {
  return voice === 'foley-aria' ? ariaRate(take) : 1;
}

type Cue = [seconds: number, rms: number, perform: (tape: FoleyTape) => void];
const scores: Record<FoleyId, Cue> = {
  'foley-thunder': [1.89, 0.145, thunder],
  'foley-crack': [0.207, 0.106, crack],
  'foley-sizzle': [1, 0.091, sizzle],
  'foley-flare': [0.407, 0.125, flare],
  'foley-xray': [0.279, 0.101, xray],
  'foley-tenor': [0.734, 0.136, tenor],
  'foley-oh': [0.556, 0.123, oh],
  'foley-snort': [0.266, 0.11, snort],
  'foley-raspberry': [0.778, 0.14, raspberry],
  'foley-concertina': [0.809, 0.12, concertina],
  'foley-aria': [0.72, 0.137, aria],
  'foley-reply': [0.37, 0.122, reply],
  'foley-flub': [0.21, 0.092, flub],
  'foley-gargle': [1, 0.124, gargle],
  'foley-shutter': [0.264, 0.091, shutter],
  'foley-ray': [0.355, 0.105, ray],
  'foley-return': [0.454, 0.122, ricochet],
  'foley-cork': [0.343, 0.124, cork],
  'foley-twang': [0.481, 0.131, twang],
};

// A valve's two half cycles differ in shape. The score's soft peak rounding
// can put a little DC back into those notes. AC-couple the print at 7 Hz.
function center(pcm: Float32Array) {
  let bias = 0;
  for (let i = 1; i < pcm.length - 1; i++) {
    const value = pcm[i] ?? 0;
    bias += 0.002 * (value - bias);
    pcm[i] = (value - bias) * Math.min(1, (pcm.length - i - 1) / 64);
  }
}

/** Render one repeatable mono cue during preparation. Cache it in the same
 * AudioBuffer pool as the rest of the effects. No audio nodes are created. */
export function renderFoley(id: FoleyId): Float32Array {
  const [seconds, level, perform] = scores[id];
  const tape = new FoleyTape(seconds, id);
  perform(tape);
  master(tape.pcm, level, 0.577);
  center(tape.pcm);
  return tape.pcm;
}

// These takes have very little energy above 5 kHz. Keep the originals
// at scoring resolution, then store a half-rate copy in the Web Audio cache.
const low = new Set<FoleyId>([
  'foley-ray',
  'foley-return',
  'foley-cork',
  'foley-twang',
  'foley-tenor',
  'foley-oh',
  'foley-raspberry',
  'foley-reply',
  'foley-flub',
]);

// A symmetric half-band filter, unity at DC. The even side taps are zero.
// Write behind the read cursor. The AudioBuffer takes its own copy.
function halve(input: Float32Array) {
  const size = Math.floor(input.length / 2);
  for (let j = 2; j < size - 2; j++) {
    const n = 2 * j;
    const near = (input[n - 1] ?? 0) + (input[n + 1] ?? 0);
    const far = (input[n - 3] ?? 0) + (input[n + 3] ?? 0);
    input[j] = 0.5 * (input[n] ?? 0) + 0.292893 * near - 0.042893 * far;
  }
  input[0] = input[1] = input[size - 2] = input[size - 1] = 0;
  return input.subarray(0, size);
}

/** The cached mono signal used for playback and recording. */
export function printFoley(id: FoleyId) {
  const pcm = renderFoley(id);
  return low.has(id)
    ? { pcm: halve(pcm), sampleRate: FOLEY_SAMPLE_RATE / 2 }
    : { pcm, sampleRate: FOLEY_SAMPLE_RATE };
}
