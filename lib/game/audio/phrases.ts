import type { AudioId } from '../catalogue/audio-assets';
import { softenEdges } from './envelope';

declare const __HOOF_PHRASE_STARTS__: Readonly<
  Partial<Record<AudioId, number>>
>;

/** Measured beat grids of the stereo masters. Return on the same chord
 * before the breakdown. Carnival already spans 26 bars of waltz. */
export const grooves: Partial<
  Record<AudioId, [bpm: number, pickup: number, beats: number]>
> = {
  main: [148, 0, 80],
  farm: [144, 16, 48],
  candy: [160, 32, 48],
  office: [116, 1, 56],
  moon: [124, 16, 32],
  // Enter on the second statement with melody over the bass. The first
  // four bars are too low to carry the entrance on small speakers.
  afterlife: [108, 25, 16],
  'boss-act1': [168, 32, 48],
  'boss-act2': [172, 0, 80],
  'boss-act3': [174, 32, 48],
};

/** Loop points in seconds, measured on the decoded sample clock. */
export interface Phrase {
  start: number;
  end: number;
}
const phrases = new WeakMap<AudioBuffer, Phrase>();
/** Lead time for the first attack and its gain ramp, in seconds. */
export const ENTRANCE = 0.012;

// Locate the attack just after the grid. Keep the entrance fade ahead
// of it and leave a replacement with no matching downbeat intact.
function downbeat(clip: AudioBuffer, grid: number) {
  const stop = Math.min(clip.length, grid + Math.round(clip.sampleRate * 0.08));
  let hit: number | undefined;
  for (let channel = 0; channel < clip.numberOfChannels; channel++) {
    const samples = clip.getChannelData(channel);
    for (let i = grid; i < (hit ?? stop); i++)
      if (Math.abs(samples[i] ?? 0) >= 0.06) hit = i;
  }
  if (hit === undefined) return;
  return Math.max(grid, hit - Math.round(clip.sampleRate * ENTRANCE));
}

// Move both ends together by at most 2 ms to cross on a shallow slope
// on both channels. The exact number of beats never changes.
function joinFrame(clip: AudioBuffer, last: number) {
  const left = clip.getChannelData(0);
  const right = clip.getChannelData(clip.numberOfChannels - 1);
  const first = Math.max(0, last - Math.round(clip.sampleRate * 0.002));
  let best = last;
  let cost = Infinity;
  for (let i = first; i <= last; i++) {
    const slope =
      Math.abs((left[i] ?? 0) - (left[i - 1] ?? 0)) +
      Math.abs((right[i] ?? 0) - (right[i - 1] ?? 0));
    if (slope < cost) {
      cost = slope;
      best = i;
    }
  }
  return best;
}

function blendLeadIn(clip: AudioBuffer, start: number, end: number) {
  // Bring the last 16 ms into the original lead-in. The last sample
  // now naturally precedes the first. Edit only once, before native play.
  const width = Math.round(0.016 * clip.sampleRate);
  for (let channel = 0; channel < clip.numberOfChannels; channel++) {
    const samples = clip.getChannelData(channel);
    // A fractional loop cursor can sample the end frame before wrapping.
    if (end < clip.length) samples[end] = samples[start] ?? 0;
    for (let i = 1; i <= width; i++) {
      const t = (i - 1) / (width - 1);
      const head = samples[start - i] ?? 0;
      samples[end - i] = head + ((samples[end - i] ?? 0) - head) * t;
    }
  }
}

/** A complete musical phrase with its playback seam prepared once per buffer. */
export function backingPhrase(key: AudioId, clip: AudioBuffer) {
  const cached = phrases.get(clip);
  if (cached) return cached;
  // The waltz already fills the recording. Close the whole bars on
  // silence, including when a decoder removes the MP3 padding.
  if (key === 'carnival') {
    softenEdges(clip, 0.001);
    const full = { start: 0, end: clip.duration };
    phrases.set(clip, full);
    return full;
  }
  const groove = grooves[key];
  if (!groove) return;
  const [bpm, pickup, beats] = groove;
  const beat = (clip.sampleRate * 60) / bpm;
  const spanFrames = Math.round(beats * beat);
  const skip =
    typeof __HOOF_PHRASE_STARTS__ === 'undefined'
      ? 0
      : (__HOOF_PHRASE_STARTS__[key] ?? 0);
  const grid = Math.round(pickup * beat) - Math.round(skip * clip.sampleRate);
  if (grid + spanFrames > clip.length) return;
  const cue = downbeat(clip, grid);
  if (cue === undefined) return;
  const start = joinFrame(clip, Math.min(cue, clip.length - spanFrames));
  const end = start + spanFrames;

  blendLeadIn(clip, start, end);
  const span = {
    start: start / clip.sampleRate,
    end: end / clip.sampleRate,
  };
  phrases.set(clip, span);
  return span;
}
